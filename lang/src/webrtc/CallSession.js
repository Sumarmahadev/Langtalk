// CallSession: all the WebRTC signaling logic for ONE 1-to-1 call.
//
// Flow:
//   callee: opens camera, then sends {type:"ready"} every 2s until an offer arrives
//   caller: opens camera, waits for "ready", then sends the offer
//   callee: answers.  Both sides queue ICE candidates until the remote
//           description is set.

export class CallSession {
  constructor({
    role, // "caller" | "callee"
    me,
    peer,
    send, // (msg) => boolean, sends through the shared WebSocket
    iceServers = [],
    getMedia, // () => Promise<MediaStream>
    onLocalStream = () => {},
    onRemoteStream = () => {},
    onState = () => {}, // (state, info?)
    onEnded = () => {}, // (reason) reason: "local"|"remote"|"declined"
    readyRetryMs = 2000,
    connectTimeoutMs = 45000,
  }) {
    this.role = role;
    this.me = me;
    this.peer = peer;
    this.sendRaw = send;
    this.iceServers = iceServers;
    this.getMedia = getMedia;
    this.onLocalStream = onLocalStream;
    this.onRemoteStream = onRemoteStream;
    this.onState = onState;
    this.onEnded = onEnded;
    this.readyRetryMs = readyRetryMs;
    this.connectTimeoutMs = connectTimeoutMs;

    this.pc = null;
    this.localStream = null;
    this.remoteStream = null;
    this.iceQueue = [];
    this.mediaReady = false;
    this.peerReady = false;
    this.offerSent = false;
    this.lastOffer = null;
    this.offerHandled = false;
    this.answerHandled = false;
    this.contacted = false;
    this.closed = false;
    this.state = "starting";
    this.readyTimer = null;
    this.timeoutTimer = null;
  }

  _setState(state, info) {
    if (this.closed) return;
    this.state = state;
    this.onState(state, info);
  }

  _send(msg) {
    this.contacted = true;
    return this.sendRaw({ ...msg, to: this.peer, from: this.me });
  }

  _clearTimers() {
    clearInterval(this.readyTimer);
    clearTimeout(this.timeoutTimer);
    this.readyTimer = null;
    this.timeoutTimer = null;
  }

  async start() {
    try {
      this.pc = new RTCPeerConnection({ iceServers: this.iceServers });
      const pc = this.pc;

      pc.onicecandidate = (e) => {
        if (e.candidate && !this.closed) {
          this._send({ type: "ice", candidate: e.candidate });
        }
      };

      pc.ontrack = (e) => {
        if (this.closed) return;
        if (e.streams && e.streams[0]) {
          this.remoteStream = e.streams[0];
        } else {
          this.remoteStream = this.remoteStream || new MediaStream();
          this.remoteStream.addTrack(e.track);
        }
        this.onRemoteStream(this.remoteStream);
      };

      pc.onconnectionstatechange = () => {
        if (this.closed) return;
        const s = pc.connectionState;
        if (s === "connected") {
          this._clearTimers();
          this._setState("connected");
        } else if (s === "disconnected") {
          this._setState("disconnected");
        } else if (s === "failed") {
          this._setState(
            "failed",
            "Could not connect. The two networks may need a TURN server."
          );
        }
      };

      this._setState("starting");
      const stream = await this.getMedia();
      if (this.closed) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      this.localStream = stream;
      this.onLocalStream(stream);
      stream.getTracks().forEach((t) => pc.addTrack(t, stream));
      this.mediaReady = true;

      this.timeoutTimer = setTimeout(() => {
        if (this.state !== "connected") {
          this._setState(
            "failed",
            `${this.peer} did not join in time. Please try again.`
          );
        }
      }, this.connectTimeoutMs);

      if (this.role === "callee") {
        this._setState("waiting");
        this._sendReady();
        this.readyTimer = setInterval(() => this._sendReady(), this.readyRetryMs);
      } else {
        this._setState("waiting");
        await this._maybeOffer();
      }
    } catch (err) {
      if (this.closed) return;
      const msg =
        err && (err.name === "NotAllowedError" || err.name === "NotFoundError")
          ? "Camera/microphone not available. Please allow access and try again."
          : `Could not start the call: ${err && err.message ? err.message : err}`;
      this._setState("failed", msg);
    }
  }

  _sendReady() {
    if (this.offerHandled || this.closed) return;
    this._send({ type: "ready" });
  }

  async _maybeOffer() {
    if (this.role !== "caller" || this.closed) return;
    if (!this.mediaReady || !this.peerReady || this.offerSent) return;
    this.offerSent = true;
    const offer = await this.pc.createOffer();
    await this.pc.setLocalDescription(offer);
    this.lastOffer = offer;
    this._setState("connecting");
    this._send({ type: "offer", offer });
  }

  async _flushIce() {
    const queued = this.iceQueue;
    this.iceQueue = [];
    for (const c of queued) {
      try {
        await this.pc.addIceCandidate(c);
      } catch (e) {
        if (!this.closed) console.warn("addIceCandidate failed", e);
      }
    }
  }

  async handleMessage(msg) {
    if (this.closed || !msg || msg.from !== this.peer) return;
    try {
      switch (msg.type) {
        case "ready":
          if (this.role !== "caller") break;
          this.peerReady = true;
          if (this.offerSent && this.lastOffer && this.state !== "connected") {
            this._send({ type: "offer", offer: this.lastOffer });
          } else {
            await this._maybeOffer();
          }
          break;

        case "offer":
          if (this.role !== "callee" || this.offerHandled) break;
          if (!this.mediaReady) break;
          this.offerHandled = true;
          clearInterval(this.readyTimer);
          this._setState("connecting");
          await this.pc.setRemoteDescription(msg.offer);
          await this._flushIce();
          {
            const answer = await this.pc.createAnswer();
            await this.pc.setLocalDescription(answer);
            this._send({ type: "answer", answer });
          }
          break;

        case "answer":
          if (this.role !== "caller" || this.answerHandled) break;
          this.answerHandled = true;
          await this.pc.setRemoteDescription(msg.answer);
          await this._flushIce();
          break;

        case "ice":
          if (!msg.candidate) break;
          if (this.pc && this.pc.remoteDescription) {
            try {
              await this.pc.addIceCandidate(msg.candidate);
            } catch (e) {
              if (!this.closed) console.warn("addIceCandidate failed", e);
            }
          } else {
            this.iceQueue.push(msg.candidate);
          }
          break;

        case "hangup":
          this._finish("remote", false);
          break;

        case "reject":
          this._finish("declined", false);
          break;

        case "peer_offline":
          if (this.state !== "connected") {
            this._setState("waiting", `${this.peer} is not online right now.`);
          }
          break;

        default:
          break;
      }
    } catch (err) {
      if (!this.closed) {
        this._setState("failed", `Call error: ${err && err.message ? err.message : err}`);
      }
    }
  }

  setMicEnabled(on) {
    this.localStream?.getAudioTracks().forEach((t) => (t.enabled = on));
  }

  setCameraEnabled(on) {
    this.localStream?.getVideoTracks().forEach((t) => (t.enabled = on));
  }

  hangup() {
    this._finish("local", true);
  }

  dispose() {
    if (this.closed) return;
    const shouldNotify = this.contacted;
    this._teardown(shouldNotify);
  }

  _finish(reason, notify) {
    if (this.closed) return;
    const onEnded = this.onEnded;
    this._teardown(notify);
    onEnded(reason);
  }

  _teardown(notify) {
    if (notify) {
      this.sendRaw({ type: "hangup", to: this.peer, from: this.me });
    }
    this.closed = true;
    this._clearTimers();
    this.localStream?.getTracks().forEach((t) => t.stop());
    try {
      this.pc?.close();
    } catch (_) {
      /* already closed */
    }
    this.iceQueue = [];
  }
}
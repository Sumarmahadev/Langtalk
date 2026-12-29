import React, { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useSocket } from "../context/SocketContext";
import { CallSession } from "../webrtc/CallSession";
import { buildIceServers, API_URL } from "../config";
import { LANGUAGES, getLanguage } from "../languages";
import { playAiVoice, stopAiVoice } from "../aiVoice";

// URL: /video?peer=<friend>&role=caller   (you pressed "Start Call")
//      /video?peer=<friend>&role=callee   (you accepted an incoming call)
//
// Live subtitles:
//   speaker's browser (speech recognition) -> backend (translate) -> listener's screen

const SpeechRecognition =
  typeof window !== "undefined"
    ? window.SpeechRecognition || window.webkitSpeechRecognition
    : null;

// ---------- small icons (no extra packages needed) ----------
const Icon = ({ d }) => (
  <svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor">
    <path d={d} />
  </svg>
);
const ICONS = {
  mic: "M12 14c1.66 0 3-1.34 3-3V5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3zm5.3-3c0 3-2.54 5.1-5.3 5.1S6.7 14 6.7 11H5c0 3.41 2.72 6.23 6 6.72V21h2v-3.28c3.28-.48 6-3.3 6-6.72h-1.7z",
  micOff:
    "M19 11h-1.7c0 .74-.16 1.43-.43 2.05l1.23 1.23c.56-.98.9-2.09.9-3.28zm-4.02.17c0-.06.02-.11.02-.17V5c0-1.66-1.34-3-3-3S9 3.34 9 5v.18l5.98 5.99zM4.27 3L3 4.27l6.01 6.01V11c0 1.66 1.33 3 2.99 3 .22 0 .44-.03.65-.08l1.66 1.66c-.71.33-1.5.52-2.31.52-2.76 0-5.3-2.1-5.3-5.1H5c0 3.41 2.72 6.23 6 6.72V21h2v-3.28c.91-.13 1.77-.45 2.54-.9L19.73 21 21 19.73 4.27 3z",
  cam: "M17 10.5V7c0-.55-.45-1-1-1H4c-.55 0-1 .45-1 1v10c0 .55.45 1 1 1h12c.55 0 1-.45 1-1v-3.5l4 4v-11l-4 4z",
  camOff:
    "M21 6.5l-4 4V7c0-.55-.45-1-1-1H9.82L21 17.18V6.5zM3.27 2L2 3.27 4.73 6H4c-.55 0-1 .45-1 1v10c0 .55.45 1 1 1h12c.21 0 .39-.08.54-.18L19.73 21 21 19.73 3.27 2z",
  end: "M12 9c-1.6 0-3.15.25-4.6.72v3.1c0 .39-.23.74-.56.9-.98.49-1.87 1.12-2.66 1.85-.18.18-.43.28-.7.28-.28 0-.53-.11-.71-.29L.29 13.08c-.18-.17-.29-.42-.29-.7 0-.28.11-.53.29-.71C3.34 8.78 7.46 7 12 7s8.66 1.78 11.71 4.67c.18.18.29.43.29.71 0 .28-.11.53-.29.71l-2.48 2.48c-.18.18-.43.29-.71.29-.27 0-.52-.11-.7-.28-.79-.73-1.68-1.36-2.66-1.85-.33-.16-.56-.51-.56-.9v-3.1C15.15 9.25 13.6 9 12 9z",
};

const CSS = `
.vc-root{position:fixed;inset:0;z-index:1000;background:#0b141a;color:#fff;overflow:hidden;font-family:system-ui,-apple-system,Segoe UI,Roboto,"Noto Sans","Noto Sans Kannada","Noto Sans Devanagari","Nirmala UI",sans-serif}
.vc-remote{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;background:#000;transition:opacity .4s}
.vc-top{position:absolute;top:0;left:0;right:0;padding:22px 16px 40px;text-align:center;background:linear-gradient(rgba(0,0,0,.55),rgba(0,0,0,0));z-index:3}
.vc-name{font-size:20px;font-weight:600;display:flex;align-items:center;justify-content:center;gap:8px}
.vc-speaking{display:inline-flex;align-items:center;justify-content:center;font-size:13px;animation:vc-talk 1s infinite}
@keyframes vc-talk{0%,100%{transform:scale(1)}50%{transform:scale(1.25)}}
.vc-sub{font-size:14px;opacity:.85;margin-top:4px}
.vc-hint{font-size:12px;opacity:.75;margin-top:2px;padding:0 20px}
.vc-hint.err{color:#ffb4bc;opacity:1}
.vc-lang{position:absolute;top:14px;left:12px;z-index:6;background:rgba(32,44,51,.88);border:1px solid rgba(255,255,255,.2);color:#fff;border-radius:999px;padding:5px 10px;font-size:13px;max-width:44vw}
.vc-lang select{background:transparent;color:#fff;border:0;font:inherit;outline:none;cursor:pointer;max-width:100%}
.vc-lang option{color:#111}
.vc-center{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;z-index:2;text-align:center;padding:0 24px}
.vc-avatar{width:132px;height:132px;border-radius:50%;background:#2a3942;display:flex;align-items:center;justify-content:center;font-size:56px;font-weight:600;color:#e9edef;position:relative}
.vc-avatar.ring::before,.vc-avatar.ring::after{content:"";position:absolute;inset:0;border-radius:50%;border:2px solid rgba(37,211,102,.55);animation:vc-pulse 2s infinite}
.vc-avatar.ring::after{animation-delay:1s}
@keyframes vc-pulse{0%{transform:scale(1);opacity:.9}100%{transform:scale(1.7);opacity:0}}
.vc-local{position:absolute;right:16px;bottom:130px;width:112px;height:160px;border-radius:14px;object-fit:cover;background:#111;border:2px solid rgba(255,255,255,.35);box-shadow:0 4px 16px rgba(0,0,0,.5);z-index:4;transform:scaleX(-1)}
.vc-subs{position:absolute;left:16px;right:144px;bottom:112px;z-index:4;display:flex;flex-direction:column;gap:6px;align-items:flex-start;pointer-events:none}
.vc-line{background:rgba(0,0,0,.66);border-radius:12px;padding:8px 12px;font-size:18px;line-height:1.3;max-width:100%;word-break:break-word;pointer-events:auto}
.vc-line small{display:block;font-size:12px;opacity:.7;margin-top:2px}
.vc-line.me{background:rgba(0,92,75,.75);font-size:14px}
.vc-line.interim{opacity:.7;font-style:italic}
.vc-word{cursor:pointer;border-bottom:1px dotted rgba(255,255,255,.55)}
.vc-word:hover{color:#8ff0c0}
.vc-popup{position:absolute;left:50%;bottom:190px;transform:translateX(-50%);z-index:7;background:rgba(20,30,35,.96);border:1px solid rgba(255,255,255,.18);border-radius:14px;padding:10px 16px;max-width:86vw;text-align:center;box-shadow:0 8px 24px rgba(0,0,0,.5)}
.vc-popup b{font-size:16px}
.vc-popup .pron{opacity:.75;font-size:13px;margin-top:2px}
.vc-popup .mean{margin-top:4px;font-size:15px}
.vc-bar{position:absolute;left:50%;bottom:28px;transform:translateX(-50%);display:flex;gap:14px;padding:12px 18px;border-radius:40px;background:rgba(32,44,51,.88);backdrop-filter:blur(8px);z-index:5;flex-wrap:wrap;justify-content:center;max-width:94vw}
.vc-btn{width:56px;height:56px;border-radius:50%;border:none;cursor:pointer;display:flex;align-items:center;justify-content:center;background:rgba(255,255,255,.16);color:#fff;transition:transform .12s,background .12s}
.vc-btn:hover{transform:scale(1.08)}
.vc-btn.off{background:#fff;color:#111}
.vc-btn.end{background:#f15c6d;color:#fff}
.vc-type{position:absolute;left:16px;right:144px;bottom:110px;z-index:5;display:flex;gap:8px}
.vc-type input{flex:1;min-width:0;height:44px;padding:0 14px;border-radius:22px;border:1px solid rgba(255,255,255,.25);background:rgba(32,44,51,.92);color:#fff;font-size:16px;outline:none}
.vc-type input::placeholder{color:rgba(255,255,255,.55)}
.vc-type input:focus{border-color:#25d366}
.vc-type button{flex:none;height:44px;padding:0 18px;border-radius:22px;border:0;background:#25d366;color:#06281f;font-weight:700;font-size:15px;cursor:pointer}
.vc-type button:disabled{opacity:.45;cursor:default}
.vc-subs.up{bottom:168px}
.vc-err{color:#ff9aa5;font-size:15px;max-width:420px}
.vc-link{color:#25d366;text-decoration:none;font-weight:600}
@media (max-width:600px){
.vc-top{padding-top:58px}
.vc-local{width:92px;height:132px;right:12px;bottom:112px}
.vc-bar{gap:8px;bottom:20px;padding:10px 12px}
.vc-btn{width:44px;height:44px}
.vc-subs{right:116px;left:12px;bottom:100px}
.vc-type{left:12px;right:116px;bottom:92px}
.vc-subs.up{bottom:150px}
.vc-line{font-size:16px}
.vc-popup{bottom:170px}
}
@media (max-width:340px){
.vc-bar{gap:6px;padding:8px 10px}
.vc-btn{width:40px;height:40px}
}
`;

// Camera + microphone. If the camera is busy (another tab, browser or app is using it),
// join with the microphone only instead of failing.
async function getLocalMedia() {
  const devices = navigator.mediaDevices;
  try {
    return await devices.getUserMedia({ video: true, audio: true });
  } catch (err) {
    const name = err && err.name;
    if (
      name === "NotReadableError" ||
      name === "NotFoundError" ||
      name === "OverconstrainedError" ||
      name === "AbortError"
    ) {
      try {
        return await devices.getUserMedia({ audio: true });
      } catch {
        /* show the original error below */
      }
    }
    throw err;
  }
}

// The caller stops ringing by itself after this long with no answer.
const RING_SECONDS = 40;

function formatTime(total) {
  const m = String(Math.floor(total / 60)).padStart(2, "0");
  const s = String(total % 60).padStart(2, "0");
  return `${m}:${s}`;
}

// split a line into words (kept) and spaces (kept, but not clickable)
function splitWords(text) {
  return String(text || "").split(/(\s+)/);
}

function Video({ currentUser, language = "en", onLanguageChange = () => {} }) {
  const [params] = useSearchParams();
  const peer = params.get("peer");
  const role = params.get("role") === "callee" ? "callee" : "caller";

  const { send, subscribe, connected } = useSocket();
  const navigate = useNavigate();
  const navigateRef = useRef(navigate);
  navigateRef.current = navigate;

  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const sessionRef = useRef(null);
  const speechId = useRef(0);
  const noAnswerRef = useRef(false); // true when WE hung up because nobody answered
  const transcriptRef = useRef([]); // "Name: what was said", used for the AI call summary

  const [status, setStatus] = useState("starting");
  const [info, setInfo] = useState("");
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [seconds, setSeconds] = useState(0);

  // subtitles
  const [translateOn, setTranslateOn] = useState(true); // I want to read subtitles
  const [peerWants, setPeerWants] = useState(false); // the other person wants subtitles
  const [captions, setCaptions] = useState([]);
  const [myInterim, setMyInterim] = useState("");
  const [recError, setRecError] = useState("");

  // spoken translation
  const [voiceOn, setVoiceOn] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [voiceMsg, setVoiceMsg] = useState("");
  const [voiceGender, setVoiceGender] = useState(() => {
    try {
      return localStorage.getItem("langtalk_voice_gender") || "female";
    } catch {
      return "female";
    }
  });

  // tap-a-word meaning (learn mode)
  const [wordInfo, setWordInfo] = useState(null); // {word, loading} | {word, meaning, pronunciation} | {word, error}

  // typing box: send subtitles by typing (no microphone needed)
  const [noCamera, setNoCamera] = useState(false); // camera busy: audio only
  const [typeOpen, setTypeOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const voiceOnRef = useRef(false);
  const voiceGenderRef = useRef(voiceGender);
  const languageRef = useRef(language);
  const queuedRef = useRef(0);
  voiceOnRef.current = voiceOn;
  voiceGenderRef.current = voiceGender;
  languageRef.current = language;

  useEffect(() => {
    try {
      localStorage.setItem("langtalk_voice_gender", voiceGender);
    } catch {
      /* ignore */
    }
  }, [voiceGender]);

  // Wait until the shared WebSocket is open the first time, then start.
  const [socketReady, setSocketReady] = useState(false);
  useEffect(() => {
    if (connected) setSocketReady(true);
  }, [connected]);

  // ---------- the call itself ----------
  useEffect(() => {
    if (!socketReady || !peer) return undefined;

    const session = new CallSession({
      role,
      me: currentUser,
      peer,
      send,
      iceServers: buildIceServers(),
      getMedia: getLocalMedia,
      onLocalStream: (stream) => {
        setNoCamera(stream.getVideoTracks().length === 0);
        if (localVideoRef.current) localVideoRef.current.srcObject = stream;
      },
      onRemoteStream: (stream) => {
        if (remoteVideoRef.current) remoteVideoRef.current.srcObject = stream;
      },
      onState: (state, message) => {
        setStatus(state);
        setInfo(message || "");
      },
      onEnded: (reason) => {
        if (reason === "declined") {
          alert(`${peer} declined your call.`);
          navigateRef.current("/", { replace: true });
        } else {
          navigateRef.current("/call-ended", {
            replace: true,
            state: {
              reason: noAnswerRef.current ? "no_answer" : reason,
              peer,
              transcript: transcriptRef.current,
            },
          });
        }
      },
    });
    sessionRef.current = session;

    const unsubscribe = subscribe((msg) => session.handleMessage(msg));
    session.start();

    return () => {
      unsubscribe();
      session.dispose();
      if (sessionRef.current === session) sessionRef.current = null;
    };
  }, [socketReady, peer, role, currentUser, send, subscribe]);

  // No answer: while I am calling and the other person has not picked up,
  // give up after RING_SECONDS. hangup() also tells the server, so the call
  // shows as "No answer" in the history, and it closes their ringing popup.
  useEffect(() => {
    if (role !== "caller" || status !== "waiting") return undefined;
    const id = setTimeout(() => {
      noAnswerRef.current = true;
      sessionRef.current?.hangup();
    }, RING_SECONDS * 1000);
    return () => clearTimeout(id);
  }, [role, status]);

  // call timer: starts when the call is connected
  useEffect(() => {
    if (status !== "connected") return undefined;
    setSeconds(0);
    const id = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [status]);

  // ---------- subtitles ----------
  const addLine = useCallback(
    (line) => {
      const now = Date.now();
      setCaptions((prev) => [...prev.slice(-3), { ...line, key: `${now}-${Math.random()}`, ts: now }]);
      if (line.original) {
        const speaker = line.who === "me" ? currentUser || "Me" : peer;
        transcriptRef.current = [...transcriptRef.current.slice(-59), `${speaker}: ${line.original}`];
      }
    },
    [currentUser, peer]
  );

  // remove subtitle lines after ~9 seconds
  useEffect(() => {
    if (captions.length === 0) return undefined;
    const id = setInterval(() => {
      const cutoff = Date.now() - 9000;
      setCaptions((prev) => {
        const next = prev.filter((l) => l.ts > cutoff);
        return next.length === prev.length ? prev : next;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [captions.length]);

  // read a translated line aloud, in MY language
  const speak = useCallback((text) => {
    const synth = typeof window !== "undefined" ? window.speechSynthesis : null;
    if (!synth || !text) return;
    const lang = getLanguage(languageRef.current);
    const base = lang.speech.split("-")[0].toLowerCase();
    const voice = synth
      .getVoices()
      .find((v) => v.lang.replace("_", "-").toLowerCase().startsWith(base));
    if (!voice) {
      // no voice on this device: get the audio from the server (Gemini AI voice)
      queuedRef.current += 1;
      setSpeaking(true);
      playAiVoice(text, voiceGenderRef.current).then((ok) => {
        queuedRef.current = Math.max(0, queuedRef.current - 1);
        setSpeaking(queuedRef.current > 0);
        setVoiceMsg(
          ok ? "" : `No ${lang.name} voice on this device and the AI voice is busy, so subtitles only.`
        );
      });
      return;
    }
    setVoiceMsg("");
    const utter = new SpeechSynthesisUtterance(text);
    utter.voice = voice;
    utter.lang = voice.lang;
    const finish = () => {
      queuedRef.current = Math.max(0, queuedRef.current - 1);
      setSpeaking(queuedRef.current > 0);
    };
    utter.onend = finish;
    utter.onerror = finish;
    queuedRef.current += 1;
    setSpeaking(true);
    synth.speak(utter);
  }, []);

  // stop talking when leaving the call
  useEffect(
    () => () => {
      try {
        window.speechSynthesis?.cancel();
        stopAiVoice();
      } catch {
        /* ignore */
      }
    },
    []
  );

  // messages from the other person: their subtitle preference and their captions
  useEffect(() => {
    return subscribe((msg) => {
      if (msg.from !== peer) return;
      if (msg.type === "translate_pref") {
        setPeerWants(!!msg.on);
      } else if (msg.type === "caption") {
        addLine({
          who: "peer",
          original: msg.original,
          translated: msg.translated,
          ok: msg.ok,
        });
        if (voiceOnRef.current && msg.ok !== false) speak(msg.translated);
      }
    });
  }, [subscribe, peer, addLine, speak]);

  // tell the other person whether I want subtitles (repeated, in case a message is missed)
  useEffect(() => {
    if (status !== "connected" || !peer) return undefined;
    const sendPref = () => send({ type: "translate_pref", to: peer, on: translateOn });
    sendPref();
    const id = setInterval(sendPref, 4000);
    return () => clearInterval(id);
  }, [status, peer, translateOn, send]);

  // Listen to my own voice only while: connected, my mic is on, and the other
  // person wants subtitles. (A muted mic must not be transcribed.)
  // not while the voice is talking, otherwise the mic would hear the translation
  const shouldListen =
    status === "connected" && micOn && peerWants && !!SpeechRecognition && !speaking;

  useEffect(() => {
    if (!shouldListen) {
      setMyInterim("");
      return undefined;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = getLanguage(language).speech;
    recognition.continuous = true;
    recognition.interimResults = true;

    let stopped = false;
    let restartTimer = null;

    recognition.onstart = () => setRecError("");

    recognition.onresult = (event) => {
      let interim = "";
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const result = event.results[i];
        const text = result[0].transcript.trim();
        if (result.isFinal) {
          if (text) {
            speechId.current += 1;
            send({ type: "speech", to: peer, text, id: speechId.current });
            addLine({ who: "me", original: text });
          }
        } else {
          interim += `${text} `;
        }
      }
      setMyInterim(interim.trim());
    };

    recognition.onerror = (event) => {
      if (event.error === "not-allowed" || event.error === "service-not-allowed") {
        setRecError("Subtitles: microphone access was blocked.");
        stopped = true;
      } else if (event.error === "language-not-supported") {
        setRecError("This browser can't recognise that language.");
        stopped = true;
      } else if (event.error === "network") {
        setRecError("Subtitles need an internet connection.");
      }
      // "no-speech" and "aborted" are normal; the session restarts below
    };

    // Chrome ends the session after a while: start it again
    recognition.onend = () => {
      if (stopped) return;
      restartTimer = setTimeout(() => {
        try {
          recognition.start();
        } catch {
          /* already started */
        }
      }, 300);
    };

    try {
      recognition.start();
    } catch {
      /* already started */
    }

    return () => {
      stopped = true;
      clearTimeout(restartTimer);
      recognition.onend = null;
      try {
        recognition.abort();
      } catch {
        /* ignore */
      }
    };
  }, [shouldListen, language, peer, send, addLine]);

  // ---------- tap-a-word meaning (learn mode) ----------
  const lookupWord = useCallback(
    async (rawWord) => {
      const word = rawWord.replace(/^[.,!?;:"'“”‘’()]+|[.,!?;:"'“”‘’()]+$/g, "").trim();
      if (!word) return;
      setWordInfo({ word, loading: true });
      try {
        const res = await fetch(`${API_URL}/word-meaning`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ word, lang: languageRef.current }),
        });
        if (!res.ok) throw new Error(String(res.status));
        const data = await res.json();
        setWordInfo({ word, meaning: data.meaning, pronunciation: data.pronunciation });
      } catch {
        setWordInfo({ word, error: true });
      }
    },
    []
  );

  // hide the word popup by itself after a few seconds
  useEffect(() => {
    if (!wordInfo || wordInfo.loading) return undefined;
    const id = setTimeout(() => setWordInfo(null), 6000);
    return () => clearTimeout(id);
  }, [wordInfo]);

  if (!peer) {
    return (
      <div style={{ textAlign: "center", marginTop: 60 }}>
        <h3>Pick a friend to call</h3>
        <Link to="/friends">👥 Go to your friends</Link>
      </div>
    );
  }

  const toggleMic = () => {
    sessionRef.current?.setMicEnabled(!micOn);
    setMicOn(!micOn);
  };
  const toggleCam = () => {
    sessionRef.current?.setCameraEnabled(!camOn);
    setCamOn(!camOn);
  };
  const toggleVoice = () => {
    const next = !voiceOn;
    setVoiceOn(next);
    setVoiceMsg("");
    if (next) {
      window.speechSynthesis?.getVoices(); // makes the browser load its voices
    } else {
      window.speechSynthesis?.cancel();
      stopAiVoice();
      queuedRef.current = 0;
      setSpeaking(false);
    }
  };
  const sendTyped = (e) => {
    e.preventDefault();
    const text = typed.trim();
    if (!text || status !== "connected") return;
    speechId.current += 1;
    if (send({ type: "speech", to: peer, text, id: speechId.current })) {
      addLine({ who: "me", original: text });
      setTyped("");
    }
  };
  const hangUp = () => {
    if (sessionRef.current) sessionRef.current.hangup();
    else navigate("/friends");
  };

  const isConnected = status === "connected";
  const isFailed = status === "failed";

  let subtitle;
  if (!socketReady) subtitle = "Connecting to server…";
  else if (isConnected) subtitle = formatTime(seconds);
  else if (status === "disconnected") subtitle = "Reconnecting…";
  else if (isFailed) subtitle = "Call failed";
  else if (role === "caller") subtitle = "Calling…";
  else subtitle = "Connecting…";

  let hint = "";
  if (isConnected && translateOn) {
    hint = SpeechRecognition
      ? "Subtitles on · headphones work best · tap a word to learn it"
      : "Subtitles on · open in Chrome or Edge to send your own speech";
  }

  if (isConnected && noCamera) hint = "Your camera is in use by another app or tab · audio only";

  return (
    <div className="vc-root">
      <style>{CSS}</style>

      {/* The other person's video, full screen */}
      <video
        ref={remoteVideoRef}
        className="vc-remote"
        style={{ opacity: isConnected ? 1 : 0 }}
        autoPlay
        playsInline
      />

      {/* The language I speak and read */}
      <div className="vc-lang" title="The language you speak and read">
        🌐{" "}
        <select value={language} onChange={(e) => onLanguageChange(e.target.value)}>
          {LANGUAGES.map((l) => (
            <option key={l.code} value={l.code}>
              {l.native} · {l.name}
            </option>
          ))}
        </select>
      </div>

      {/* Name + timer / status */}
      <div className="vc-top">
        <div className="vc-name">
          {peer}
          {speaking && (
            <span className="vc-speaking" title="Playing the translated voice">
              🗣️
            </span>
          )}
        </div>
        <div className="vc-sub">{subtitle}</div>
        {recError ? (
          <div className="vc-hint err">{recError}</div>
        ) : voiceMsg ? (
          <div className="vc-hint err">{voiceMsg}</div>
        ) : (
          hint && <div className="vc-hint">{hint}</div>
        )}
      </div>

      {/* Before the call connects: big avatar (like WhatsApp "Calling…") */}
      {!isConnected && (
        <div className="vc-center">
          <div className={`vc-avatar ${isFailed ? "" : "ring"}`}>
            {peer.charAt(0).toUpperCase()}
          </div>
          {info && <div className="vc-err">{info}</div>}
          {isFailed && (
            <Link className="vc-link" to="/friends">
              ← Back to friends
            </Link>
          )}
        </div>
      )}

      {/* Subtitles */}
      {translateOn && isConnected && (captions.length > 0 || myInterim) && (
        <div className={`vc-subs ${typeOpen ? "up" : ""}`}>
          {captions.map((l) =>
            l.who === "peer" ? (
              <div className="vc-line" key={l.key}>
                {splitWords(l.translated).map((part, i) =>
                  /^\s+$/.test(part) || !part ? (
                    part
                  ) : (
                    <span className="vc-word" key={i} onClick={() => lookupWord(part)}>
                      {part}
                    </span>
                  )
                )}
                {l.ok === false ? (
                  <small>(could not translate)</small>
                ) : (
                  l.translated !== l.original && <small>{l.original}</small>
                )}
              </div>
            ) : (
              <div className="vc-line me" key={l.key}>
                You: {l.original}
              </div>
            )
          )}
          {myInterim && <div className="vc-line me interim">You: {myInterim}</div>}
        </div>
      )}

      {/* Tap-a-word meaning popup */}
      {wordInfo && (
        <div className="vc-popup" onClick={() => setWordInfo(null)}>
          <b>{wordInfo.word}</b>
          {wordInfo.loading ? (
            <div className="mean">Looking it up…</div>
          ) : wordInfo.error ? (
            <div className="mean">Could not look that up right now.</div>
          ) : (
            <>
              {wordInfo.pronunciation && <div className="pron">{wordInfo.pronunciation}</div>}
              <div className="mean">{wordInfo.meaning}</div>
            </>
          )}
        </div>
      )}

      {/* Typing box */}
      {typeOpen && isConnected && (
        <form className="vc-type" onSubmit={sendTyped}>
          <input
            type="text"
            value={typed}
            maxLength={300}
            autoFocus
            autoComplete="off"
            placeholder={peerWants ? "Type a message…" : "Type… (friend has subtitles off)"}
            onChange={(e) => setTyped(e.target.value)}
          />
          <button type="submit" disabled={!typed.trim()}>
            Send
          </button>
        </form>
      )}

      {/* Your own small video */}
      <video ref={localVideoRef} className="vc-local" autoPlay muted playsInline />

      {/* Bottom controls */}
      <div className="vc-bar">
        <button
          className={`vc-btn ${camOn ? "" : "off"}`}
          onClick={toggleCam}
          title={camOn ? "Turn camera off" : "Turn camera on"}
        >
          <Icon d={camOn ? ICONS.cam : ICONS.camOff} />
        </button>
        <button
          className={`vc-btn ${micOn ? "" : "off"}`}
          onClick={toggleMic}
          title={micOn ? "Mute" : "Unmute"}
        >
          <Icon d={micOn ? ICONS.mic : ICONS.micOff} />
        </button>
        <button
          className={`vc-btn ${translateOn ? "" : "off"}`}
          onClick={() => setTranslateOn((on) => !on)}
          title={translateOn ? "Turn subtitles off" : "Turn subtitles on"}
        >
          <span style={{ fontWeight: 700, fontSize: 16 }}>CC</span>
        </button>
        <button
          className="vc-btn"
          onClick={toggleVoice}
          title={voiceOn ? "Spoken translation is ON (click to turn off)" : "Spoken translation is OFF (click to turn on)"}
          style={{
            background: voiceOn ? "#16a34a" : "#dc2626",
            color: "#fff",
            flexDirection: "column",
            gap: 0,
          }}
        >
          <span style={{ fontSize: 20, lineHeight: 1 }}>{voiceOn ? "🔊" : "🔇"}</span>
          <span style={{ fontSize: 10, fontWeight: 700, lineHeight: 1 }}>
            {voiceOn ? "ON" : "OFF"}
          </span>
        </button>
        <button
          className="vc-btn"
          onClick={() => setVoiceGender((g) => (g === "female" ? "male" : "female"))}
          title={`AI voice: ${voiceGender === "female" ? "Female" : "Male"} (tap to switch)`}
          style={{ flexDirection: "column", gap: 0 }}
        >
          <span style={{ fontSize: 18, lineHeight: 1 }}>{voiceGender === "female" ? "♀️" : "♂️"}</span>
          <span style={{ fontSize: 9, fontWeight: 700, lineHeight: 1 }}>
            {voiceGender === "female" ? "F" : "M"}
          </span>
        </button>
        <button
          className={`vc-btn ${typeOpen ? "" : "off"}`}
          onClick={() => setTypeOpen((open) => !open)}
          title={typeOpen ? "Hide typing box" : "Type a message instead of speaking"}
        >
          <span style={{ fontSize: 22 }}>⌨️</span>
        </button>
        <button className="vc-btn end" onClick={hangUp} title="End call">
          <Icon d={ICONS.end} />
        </button>
      </div>
    </div>
  );
}

export default Video;
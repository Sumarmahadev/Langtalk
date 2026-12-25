import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useSocket } from "../context/SocketContext";
import { RINGTONE_URL } from "../config";

function IncomingCall({ currentUser }) {
  const { send, subscribe } = useSocket();
  const navigate = useNavigate();
  const [caller, setCaller] = useState(null);
  const [soundBlocked, setSoundBlocked] = useState(false);
  const ringtone = useRef(null);
  const timeout = useRef(null);

  const tryPlay = () => {
    const audio = ringtone.current;
    if (!audio) return;
    audio
      .play()
      .then(() => setSoundBlocked(false))
      .catch((err) => {
        console.warn("Ringtone could not play:", err.name, err.message);
        setSoundBlocked(true);
      });
  };

  const stopRinging = () => {
    clearTimeout(timeout.current);
    setSoundBlocked(false);
    if (ringtone.current) {
      ringtone.current.pause();
      ringtone.current.currentTime = 0;
    }
    if (navigator.vibrate) navigator.vibrate(0);
  };

  useEffect(() => {
    return subscribe((msg) => {
      if (msg.type === "incoming_call") {
        setCaller(msg.from);
        if (!ringtone.current) {
          const audio = new Audio(RINGTONE_URL);
          audio.loop = true;
          audio.onerror = () =>
            console.warn("Ringtone file not found or not supported:", RINGTONE_URL);
          ringtone.current = audio;
        }
        tryPlay();
        if (navigator.vibrate) navigator.vibrate([400, 200, 400, 200, 400]);
        clearTimeout(timeout.current);
        timeout.current = setTimeout(() => {
          stopRinging();
          setCaller(null);
        }, 45000);
      } else if (msg.type === "hangup") {
        setCaller((current) => (current === msg.from ? null : current));
        stopRinging();
      }
    });
  }, [subscribe]);

  // If the browser blocked the sound, start it on the person's next click / key press
  useEffect(() => {
    if (!caller || !soundBlocked) return undefined;
    const retry = () => tryPlay();
    window.addEventListener("pointerdown", retry, { once: true });
    window.addEventListener("keydown", retry, { once: true });
    return () => {
      window.removeEventListener("pointerdown", retry);
      window.removeEventListener("keydown", retry);
    };
  }, [caller, soundBlocked]);

  useEffect(() => stopRinging, []);

  if (!caller) return null;

  const accept = () => {
    stopRinging();
    const from = caller;
    setCaller(null);
    navigate(`/video?peer=${encodeURIComponent(from)}&role=callee`);
  };

  const decline = () => {
    stopRinging();
    send({ type: "reject", to: caller, from: currentUser });
    setCaller(null);
  };

  return (
    <div
      role="alertdialog"
      style={{
        position: "fixed",
        top: 20,
        left: "50%",
        transform: "translateX(-50%)",
        zIndex: 9999,
        width: "min(92vw, 380px)",
        background: "#fff",
        border: "2px solid #128c7e",
        borderRadius: 16,
        padding: "16px 20px",
        boxShadow: "0 8px 24px rgba(0,0,0,0.25)",
        textAlign: "center",
      }}
    >
      <h4 style={{ margin: "0 0 12px" }}>📞 Incoming call from {caller}</h4>
      {soundBlocked && (
        <p style={{ margin: "0 0 12px", fontSize: 14, color: "#667781" }}>
          🔔 Tap anywhere to turn on the ringtone
        </p>
      )}
      <button
        onClick={accept}
        style={{
          marginRight: 12,
          padding: "10px 20px",
          borderRadius: 999,
          border: 0,
          background: "#128c7e",
          color: "#fff",
          fontWeight: 600,
          cursor: "pointer",
        }}
      >
        ✅ Accept
      </button>
      <button
        onClick={decline}
        style={{
          padding: "10px 20px",
          borderRadius: 999,
          border: 0,
          background: "#e5484d",
          color: "#fff",
          fontWeight: 600,
          cursor: "pointer",
        }}
      >
        ❌ Decline
      </button>
    </div>
  );
}

export default IncomingCall;
import React from "react";
import { useLocation, useNavigate } from "react-router-dom";

const MESSAGES = {
  local: "You ended the call.",
  remote: "The other person ended the call.",
  declined: "The call was declined.",
};

function CallEnded() {
  const navigate = useNavigate();
  const { state } = useLocation();
  const text = MESSAGES[state?.reason] || "The call has ended.";

  return (
    <div className="lt-page" style={{ textAlign: "center", paddingTop: 80 }}>
      <div style={{ fontSize: 56 }}>📴</div>
      <h1>Call ended</h1>
      <p className="sub">{text}</p>
      <div style={{ display: "flex", gap: 12, justifyContent: "center", flexWrap: "wrap" }}>
        <button className="lt-btn primary" onClick={() => navigate("/")}>
          🏠 Back to Home
        </button>
        <button className="lt-btn ghost" onClick={() => navigate("/friends")}>
          👥 Friends
        </button>
      </div>
    </div>
  );
}

export default CallEnded;
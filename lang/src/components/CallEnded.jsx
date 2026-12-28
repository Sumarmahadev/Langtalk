import React from "react";
import { useLocation, useNavigate } from "react-router-dom";

function CallEnded() {
  const navigate = useNavigate();
  const { state } = useLocation();
  const peer = state?.peer || "They";

  const MESSAGES = {
    local: "You ended the call.",
    remote: "The other person ended the call.",
    declined: "The call was declined.",
    no_answer: `${peer} didn't answer. Try again later.`,
  };
  const text = MESSAGES[state?.reason] || "The call has ended.";

  return (
    <div style={{ textAlign: "center", marginTop: "100px" }}>
      <h2>📴 Call Ended</h2>
      <p>{text}</p>
      <button onClick={() => navigate("/friends")} style={{ marginTop: "20px", padding: "10px 20px" }}>
        🔙 Back to Friends
      </button>
    </div>
  );
}

export default CallEnded;
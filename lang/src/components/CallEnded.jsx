import React, { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { API_URL } from "../config";

function CallEnded() {
  const navigate = useNavigate();
  const { state } = useLocation();
  const peer = state?.peer || "They";
  const transcript = state?.transcript || [];

  const MESSAGES = {
    local: "You ended the call.",
    remote: "The other person ended the call.",
    declined: "The call was declined.",
    no_answer: `${peer} didn't answer. Try again later.`,
  };
  const text = MESSAGES[state?.reason] || "The call has ended.";

  // a short AI summary of what was said, only when there was enough of a
  // conversation to summarize (skip very short or empty calls)
  const [summary, setSummary] = useState(null); // null=not tried, ""=loading, string=done, false=failed
  useEffect(() => {
    if (transcript.length < 2) return;
    setSummary("");
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`${API_URL}/call-summary`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ peer, lines: transcript }),
        });
        if (!res.ok) throw new Error(String(res.status));
        const data = await res.json();
        if (!cancelled) setSummary(data.summary || false);
      } catch {
        if (!cancelled) setSummary(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div style={{ textAlign: "center", marginTop: "100px", padding: "0 20px" }}>
      <h2>📴 Call Ended</h2>
      <p>{text}</p>

      {summary === "" && (
        <p style={{ opacity: 0.7, fontSize: 14 }}>Writing a short summary of the call…</p>
      )}
      {summary && (
        <div
          style={{
            maxWidth: 480,
            margin: "16px auto",
            textAlign: "left",
            background: "#f3f4f6",
            borderRadius: 12,
            padding: "14px 18px",
            whiteSpace: "pre-line",
            fontSize: 15,
            lineHeight: 1.5,
          }}
        >
          <b>Call summary</b>
          <div style={{ marginTop: 6 }}>{summary}</div>
        </div>
      )}

      <button onClick={() => navigate("/friends")} style={{ marginTop: "20px", padding: "10px 20px" }}>
        🔙 Back to Friends
      </button>
    </div>
  );
}

export default CallEnded;
import React, { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { API_URL } from "../config";

// "12:05" or "1:02:05"
function formatDuration(total) {
  const s = Math.max(0, Number(total) || 0);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
}

// "Today, 3:42 PM" / "Yesterday, 9:10 AM" / "12 Dec, 4:30 PM"
function formatWhen(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const time = d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  const startOfDay = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((startOfDay(new Date()) - startOfDay(d)) / 86400000);
  if (days === 0) return `Today, ${time}`;
  if (days === 1) return `Yesterday, ${time}`;
  const date = d.toLocaleDateString([], { day: "numeric", month: "short" });
  return `${date}, ${time}`;
}

// What to show under the name, from MY point of view
function describe(call) {
  const out = call.direction === "outgoing";
  const arrow = out ? "↗" : "↙";
  switch (call.status) {
    case "completed":
      return { text: `${arrow} ${out ? "Outgoing" : "Incoming"} · ${formatDuration(call.duration_seconds)}`, bad: false };
    case "declined":
      return { text: out ? `${arrow} Declined by them` : `${arrow} You declined`, bad: false };
    case "missed":
      return { text: out ? `${arrow} No answer` : `${arrow} Missed call`, bad: !out };
    default:
      return { text: `${arrow} ${out ? "Outgoing" : "Incoming"}`, bad: false };
  }
}

function History({ currentUser }) {
  const [calls, setCalls] = useState(null); // null = loading
  const [error, setError] = useState("");
  const [calling, setCalling] = useState("");
  const navigate = useNavigate();

  const load = useCallback(async () => {
    try {
      const res = await fetch(`${API_URL}/call-history/${encodeURIComponent(currentUser)}`);
      if (!res.ok) {
        let detail = "";
        try {
          detail = (await res.json()).detail;
        } catch {
          /* no body */
        }
        throw new Error(detail || "Could not load your calls.");
      }
      setCalls(await res.json());
      setError("");
    } catch (err) {
      setError(err.message === "Failed to fetch" ? "Could not reach the server." : err.message);
      setCalls((prev) => prev ?? []);
    }
  }, [currentUser]);

  useEffect(() => {
    load();
  }, [load]);

  const callBack = async (peer) => {
    setCalling(peer);
    setError("");
    try {
      const res = await fetch(`${API_URL}/start-call`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ from: currentUser, to: peer }),
      });
      if (res.ok) {
        navigate(`/video?peer=${encodeURIComponent(peer)}&role=caller`);
        return;
      }
      setError(res.status === 404 ? `${peer} is not online right now.` : "Could not start the call.");
    } catch {
      setError("Could not reach the server.");
    } finally {
      setCalling("");
    }
  };

  return (
    <div className="lt-page">
      <h1>Recent calls</h1>
      <p className="sub">
        {calls === null ? "Loading…" : calls.length === 0 ? "Your calls will appear here." : "Your last 50 calls."}
      </p>

      {error && <p className="lt-error">{error}</p>}

      {calls === null && (
        <div className="lt-list">
          <div className="lt-skel" />
          <div className="lt-skel" />
          <div className="lt-skel" />
        </div>
      )}

      {calls && calls.length === 0 && !error && (
        <div className="lt-empty">
          <div>No calls yet.</div>
          <Link className="lt-btn primary" to="/friends">
            Call a friend
          </Link>
        </div>
      )}

      {calls && calls.length > 0 && (
        <div className="lt-list">
          {calls.map((c) => {
            const info = describe(c);
            return (
              <div className="lt-row" key={c.id}>
                <div className="lt-avatar">{c.peer.charAt(0).toUpperCase()}</div>
                <div className="who">
                  <div className="name">{c.peer}</div>
                  <div className={`lt-meta ${info.bad ? "bad" : ""}`}>{info.text}</div>
                  <div className="lt-when">{formatWhen(c.started_at)}</div>
                </div>
                <button
                  className="lt-btn ghost sm"
                  disabled={calling === c.peer}
                  onClick={() => callBack(c.peer)}
                  title={`Call ${c.peer}`}
                >
                  {calling === c.peer ? "Calling…" : "📞 Call"}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default History;
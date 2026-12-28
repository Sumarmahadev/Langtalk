import React, { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { API_URL } from "../config";

// My friends, with a green dot for the ones who are online right now.
// The list refreshes every 5 seconds while this page is open.
function FriendList({ currentUser }) {
  const [friends, setFriends] = useState(null); // null = still loading
  const [error, setError] = useState("");
  const [calling, setCalling] = useState("");
  const navigate = useNavigate();

  const load = useCallback(async () => {
    try {
      const res = await fetch(`${API_URL}/friends-status/${encodeURIComponent(currentUser)}`);
      if (!res.ok) throw new Error("bad status");
      const data = await res.json();
      data.sort((a, b) => Number(b.online) - Number(a.online) || a.username.localeCompare(b.username));
      setFriends(data);
      setError("");
    } catch {
      setError("Could not load your friends. Is the backend running?");
      setFriends((prev) => prev ?? []);
    }
  }, [currentUser]);

  useEffect(() => {
    load();
    const id = setInterval(() => {
      if (!document.hidden) load();
    }, 5000);
    return () => clearInterval(id);
  }, [load]);

  const startCall = async (friend) => {
    setCalling(friend);
    setError("");
    try {
      const res = await fetch(`${API_URL}/start-call`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ from: currentUser, to: friend }),
      });
      if (res.ok) {
        navigate(`/video?peer=${encodeURIComponent(friend)}&role=caller`);
        return;
      }
      let detail = "";
      try {
        detail = (await res.json()).detail;
      } catch {
        /* no body */
      }
      setError(detail === "User is not online" ? `${friend} is not online right now.` : detail || "Could not start the call.");
      load();
    } catch {
      setError("Could not reach the server.");
    } finally {
      setCalling("");
    }
  };

  const onlineCount = friends ? friends.filter((f) => f.online).length : 0;

  return (
    <div className="lt-page">
      <div className="lt-page-head">
        <div>
          <h1>Friends</h1>
          <p className="sub">
            {friends === null
              ? "Loading…"
              : friends.length === 0
              ? "Add a friend to start a call."
              : `${onlineCount} online · tap Call to start a video call.`}
          </p>
        </div>
        <Link className="lt-btn ghost sm" to="/history">
          🕘 Recent calls
        </Link>
      </div>

      {error && <p className="lt-error">{error}</p>}

      {friends === null && (
        <div className="lt-list">
          <div className="lt-skel" />
          <div className="lt-skel" />
          <div className="lt-skel" />
        </div>
      )}

      {friends && friends.length === 0 && (
        <div className="lt-empty">
          <div>No friends yet.</div>
          <Link className="lt-btn primary" to="/add-friend">
            Add a friend
          </Link>
        </div>
      )}

      {friends && friends.length > 0 && (
        <div className="lt-list">
          {friends.map((f) => (
            <div className="lt-row" key={f.username}>
              <div className="lt-avatar-wrap">
                <div className="lt-avatar">{f.username.charAt(0).toUpperCase()}</div>
                <span className={`lt-dot ${f.online ? "on" : ""}`} title={f.online ? "Online" : "Offline"} />
              </div>
              <div className="who">
                <div className="name">{f.username}</div>
                <div className={`lt-status ${f.online ? "on" : ""}`}>{f.online ? "Online" : "Offline"}</div>
              </div>
              <button
                className="lt-btn primary sm"
                disabled={!f.online || calling === f.username}
                onClick={() => startCall(f.username)}
                title={f.online ? `Call ${f.username}` : `${f.username} is offline`}
              >
                {calling === f.username ? "Calling…" : "📞 Call"}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default FriendList;
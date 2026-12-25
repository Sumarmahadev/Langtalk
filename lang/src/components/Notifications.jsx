import React, { useEffect, useState } from "react";
import { API_URL } from "../config";

function Notifications({ currentUser }) {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch(`${API_URL}/friend-requests/${currentUser}`)
      .then((res) => {
        if (!res.ok) throw new Error("bad response");
        return res.json();
      })
      .then((data) => setRequests(data))
      .catch((err) => {
        console.error(err);
        setError("Could not load your requests. Is the backend running?");
      })
      .finally(() => setLoading(false));
  }, [currentUser]);

  const acceptRequest = async (fromUser) => {
    setError("");
    try {
      const res = await fetch(`${API_URL}/accept-request`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ from_user: fromUser, to_user: currentUser }),
      });
      const result = await res.json().catch(() => ({}));
      if (res.ok) {
        setRequests((prev) => prev.filter((user) => user !== fromUser));
      } else {
        setError(result.detail || "Could not accept the request.");
      }
    } catch (err) {
      console.error(err);
      setError("Could not reach the server.");
    }
  };

  return (
    <div className="lt-page">
      <h1>Notifications</h1>
      <p className="sub">Friend requests waiting for you.</p>

      {error && <p className="lt-error" style={{ marginBottom: 12 }}>{error}</p>}

      {loading ? (
        <div className="lt-list">
          <div className="lt-skel" />
          <div className="lt-skel" />
        </div>
      ) : requests.length === 0 ? (
        <div className="lt-empty">
          <p style={{ margin: 0 }}>No new friend requests.</p>
        </div>
      ) : (
        <div className="lt-list">
          {requests.map((user) => (
            <div className="lt-row" key={user}>
              <div className="lt-avatar">{user.charAt(0).toUpperCase()}</div>
              <div className="name">{user} wants to be your friend</div>
              <button className="lt-btn primary sm" onClick={() => acceptRequest(user)}>
                ✓ Accept
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default Notifications;
import React, { useEffect, useState } from "react";
import { API_URL } from "../config";

function AddFriend({ currentUser }) {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [sent, setSent] = useState([]); // usernames we already sent a request to

  useEffect(() => {
    fetch(`${API_URL}/available-users/${currentUser}`)
      .then((res) => {
        if (!res.ok) throw new Error("bad response");
        return res.json();
      })
      .then((data) => setUsers(data))
      .catch((err) => {
        console.error("Failed to fetch users:", err);
        setError("Could not load users. Is the backend running?");
      })
      .finally(() => setLoading(false));
  }, [currentUser]);

  const sendRequest = async (to_user) => {
    setError("");
    try {
      const res = await fetch(`${API_URL}/friend-request`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ from_user: currentUser, to_user }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.detail || "Could not send the request.");
      } else {
        setSent((prev) => [...prev, to_user]);
      }
    } catch (err) {
      console.error("Request failed:", err);
      setError("Could not reach the server.");
    }
  };

  const visible = users
    .filter((u) => u.username !== currentUser)
    .filter((u) => u.username.toLowerCase().includes(query.trim().toLowerCase()));

  return (
    <div className="lt-page">
      <h1>Add friends</h1>
      <p className="sub">Send a request. They can accept it from their Notifications.</p>

      <input
        className="lt-input lt-search"
        type="search"
        placeholder="Search by username"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />

      {error && <p className="lt-error" style={{ marginBottom: 12 }}>{error}</p>}

      {loading ? (
        <div className="lt-list">
          <div className="lt-skel" />
          <div className="lt-skel" />
        </div>
      ) : visible.length === 0 ? (
        <div className="lt-empty">
          <p style={{ margin: 0 }}>
            {users.length === 0
              ? "No new people to add right now."
              : "No one matches your search."}
          </p>
        </div>
      ) : (
        <div className="lt-list">
          {visible.map((user) => {
            const requested = sent.includes(user.username);
            return (
              <div className="lt-row" key={user.username}>
                <div className="lt-avatar">{user.username.charAt(0).toUpperCase()}</div>
                <div className="name">{user.username}</div>
                <button
                  className={`lt-btn sm ${requested ? "ghost" : "primary"}`}
                  onClick={() => sendRequest(user.username)}
                  disabled={requested}
                >
                  {requested ? "✓ Requested" : "➕ Add"}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default AddFriend;
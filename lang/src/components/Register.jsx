import React, { useState } from "react";
import { API_URL } from "../config";
import AuthShell from "./AuthShell";

function Register({ onRegister, onBack }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleRegister = async (e) => {
    e.preventDefault();
    if (!username.trim() || !password) {
      setError("Both fields are required.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`${API_URL}/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: username.trim(), password }),
      });

      let data = {};
      try {
        data = await res.json();
      } catch {
        /* no JSON body */
      }

      if (!res.ok) {
        setError(data.detail || "Registration failed.");
        return;
      }

      alert("✅ Registration successful! Please log in.");
      onRegister(); // back to the login page
    } catch (err) {
      setError("Could not reach the server. Is the backend running?");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell>
      <form className="lt-auth-card" onSubmit={handleRegister}>
        <h2>Create your account</h2>
        <p className="sub">It takes less than a minute.</p>

        <label className="lt-field">
          <span>Username</span>
          <input
            className="lt-input"
            type="text"
            autoComplete="username"
            placeholder="Choose a username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
          />
        </label>

        <label className="lt-field">
          <span>Password</span>
          <input
            className="lt-input"
            type="password"
            autoComplete="new-password"
            placeholder="Choose a password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>

        {error && <p className="lt-error">{error}</p>}

        <button className="lt-btn primary" type="submit" disabled={loading}>
          {loading ? "Creating account…" : "Register"}
        </button>

        <p className="lt-auth-switch">
          Already have an account?{" "}
          <button type="button" className="lt-linkbtn" onClick={onBack}>
            Log in
          </button>
        </p>
      </form>
    </AuthShell>
  );
}

export default Register;
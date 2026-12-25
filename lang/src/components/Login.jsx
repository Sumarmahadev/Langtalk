import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { API_URL } from "../config";
import AuthShell from "./AuthShell";

function Login({ onLogin, onShowRegister }) {
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const navigate = useNavigate();

  const handleLogin = async (e) => {
    e.preventDefault();
    if (!name.trim() || !password) {
      setError("Enter your username and password.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`${API_URL}/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: name.trim(), password }),
      });
      if (res.status === 401) {
        setError("Wrong username or password.");
        return;
      }
      if (res.status === 429) {
        setError("Too many wrong attempts. Try again in a few minutes.");
        return;
      }
      if (!res.ok) throw new Error("Login failed");

      const data = await res.json();
      if (data.user && data.token) {
        navigate("/", { replace: true }); // go to the main page
        onLogin(data.user, data.language || "en", data.token);
      } else if (data.user) {
        setError("The server did not send a login token. Restart the backend with the new main.py.");
      } else {
        setError("Wrong username or password.");
      }
    } catch (err) {
      setError("Could not reach the server. Is the backend running?");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell>
      <form className="lt-auth-card" onSubmit={handleLogin}>
        <h2>Welcome back</h2>
        <p className="sub">Log in to call your friends.</p>

        <label className="lt-field">
          <span>Username</span>
          <input
            className="lt-input"
            type="text"
            autoComplete="username"
            placeholder="Enter your username"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>

        <label className="lt-field">
          <span>Password</span>
          <input
            className="lt-input"
            type="password"
            autoComplete="current-password"
            placeholder="Enter your password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>

        {error && <p className="lt-error">{error}</p>}

        <button className="lt-btn primary" type="submit" disabled={loading}>
          {loading ? "Logging in…" : "Log in"}
        </button>

        <p className="lt-auth-switch">
          New to Langtalk?{" "}
          <button type="button" className="lt-linkbtn" onClick={onShowRegister}>
            Create an account
          </button>
        </p>
      </form>
    </AuthShell>
  );
}

export default Login;
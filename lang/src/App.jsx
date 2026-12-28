import { Routes, Route } from "react-router-dom";
import "./App.css";
import Navbar from "./components/Navbar";
import Main2 from "./components/Main2";
import Logout from "./components/Logout";
import Video from "./components/Video";
import Login from "./components/Login";
import Register from "./components/Register";
import AddFriend from "./components/Addfriend";
import Notifications from "./components/Notifications";
import FriendList from "./components/FriendList";
import History from "./components/History";
import CallEnded from "./components/CallEnded";
import IncomingCall from "./components/IncomingCall";
import { SocketProvider } from "./context/SocketContext";
import { API_URL } from "./config";
import { getToken, setToken } from "./auth";
import { useEffect, useState } from "react";

function readSaved(key, fallback = null) {
  try {
    return sessionStorage.getItem(key) || fallback;
  } catch {
    return fallback;
  }
}

function save(key, value) {
  try {
    sessionStorage.setItem(key, value);
  } catch {
    /* storage blocked: stay logged in until the page reloads */
  }
}

function clearSession() {
  setToken(null);
  try {
    sessionStorage.removeItem("username");
    sessionStorage.removeItem("language");
  } catch {
    /* ignore */
  }
}

function App() {
  // Logged in only if we have BOTH a saved name and a login token
  const [user, setUser] = useState(() => (getToken() ? readSaved("username") : null));
  const [language, setLanguage] = useState(() => readSaved("language", "en"));
  const [showRegister, setShowRegister] = useState(false);

  const handleLogin = (username, lang = "en", token = null) => {
    setToken(token);
    setUser(username);
    setLanguage(lang);
    save("username", username);
    save("language", lang);
  };

  const handleLogout = () => {
    clearSession();
    setUser(null);
    setShowRegister(false);
  };

  // The backend (or the WebSocket) said our login is no longer valid
  useEffect(() => {
    const onUnauthorized = () => {
      clearSession();
      setUser(null);
      setShowRegister(false);
    };
    window.addEventListener("lt-unauthorized", onUnauthorized);
    return () => window.removeEventListener("lt-unauthorized", onUnauthorized);
  }, []);

  // The language I speak and read. The backend uses it to translate subtitles.
  const handleLanguageChange = async (code) => {
    setLanguage(code);
    save("language", code);
    try {
      await fetch(`${API_URL}/set-language`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: user, language: code }),
      });
    } catch (err) {
      console.warn("Could not save language:", err);
    }
  };

  // Not logged in: show Login or Register
  if (!user) {
    return showRegister ? (
      <Register
        onRegister={() => setShowRegister(false)}
        onBack={() => setShowRegister(false)}
      />
    ) : (
      <Login onLogin={handleLogin} onShowRegister={() => setShowRegister(true)} />
    );
  }

  return (
    <SocketProvider user={user}>
      <IncomingCall currentUser={user} />
      <Routes>
        <Route path="/" element={<Navbar onLogout={handleLogout} />}>
          <Route index element={<Main2 currentUser={user} />} />
          <Route
            path="video"
            element={
              <Video
                currentUser={user}
                language={language}
                onLanguageChange={handleLanguageChange}
              />
            }
          />
          <Route path="call-ended" element={<CallEnded />} />
          <Route path="logout" element={<Logout onLogout={handleLogout} />} />
          <Route path="add-friend" element={<AddFriend currentUser={user} />} />
          <Route path="notifications" element={<Notifications currentUser={user} />} />
          <Route path="friends" element={<FriendList currentUser={user} />} />
          <Route path="history" element={<History currentUser={user} />} />
        </Route>
      </Routes>
    </SocketProvider>
  );
}

export default App;
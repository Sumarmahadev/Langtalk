import React from "react";
import { Link } from "react-router-dom";

const STEPS = [
  { title: "Add a friend", text: "Find people on Langtalk and send them a friend request." },
  { title: "Start a video call", text: "Pick a friend from your list and press Call." },
  {
    title: "Hear them in your language",
    text: "Each person speaks their own language and hears the other in theirs.",
    soon: true,
  },
];

const FEATURES = [
  { title: "Video calls", text: "Call any friend with camera and microphone, right in the browser.", live: true },
  { title: "Friends list", text: "Add friends, accept requests and start a call in one tap.", live: true },
 { title: "Live subtitles", text: "See what the other person says in your language as they speak.", live: true },
{ title: "Spoken translation", text: "Switch translation on and hear their words in your language.", live: true },
]

const LANGUAGES = [
  "ಕನ್ನಡ · Kannada",
  "हिन्दी · Hindi",
  "English",
  "தமிழ் · Tamil",
  "తెలుగు · Telugu",
  "मराठी · Marathi",
];

function Tag({ live }) {
  return <span className={`lt-tag ${live ? "live" : "soon"}`}>{live ? "Available" : "Coming soon"}</span>;
}

function Main2({ currentUser }) {
  return (
    <>
      <header className="lt-hero">
        <div>
          {currentUser && <span className="lt-eyebrow">Welcome back, {currentUser}</span>}
          <h1>
            Talk in your language. <span>They hear theirs.</span>
          </h1>
          <p>
            Video calls for friends and family who don&apos;t share a language.
            Speak Kannada, Hindi or English — and be understood.
          </p>
          <div className="lt-cta">
            <Link to="/friends" className="lt-btn primary">
              📞 Start a call
            </Link>
            <Link to="/add-friend" className="lt-btn ghost">
              ➕ Find friends
            </Link>
          </div>
        </div>

        {/* Example of how a translated call will look */}
        <div className="lt-demo" aria-label="Example of a translated conversation">
          <div className="lt-demo-top">
            <span>Priya · Hindi</span>
            <b>● Example</b>
          </div>
          <div className="lt-bubble them">
            <small>Priya says (Hindi)</small>
            नमस्ते, आप कैसे हैं?
            <small style={{ marginTop: 6 }}>You hear (Kannada)</small>
            ನಮಸ್ಕಾರ, ನೀವು ಹೇಗಿದ್ದೀರಿ?
          </div>
          <div className="lt-bubble you">
            <small>You say (Kannada)</small>
            ನಾನು ಚೆನ್ನಾಗಿದ್ದೇನೆ, ಧನ್ಯವಾದಗಳು!
            <small style={{ marginTop: 6 }}>Priya hears (Hindi)</small>
            मैं ठीक हूँ, धन्यवाद!
          </div>
          <div className="lt-demo-note">Translation is being built — this is an example of what it will do.</div>
        </div>
      </header>

      <section className="lt-section">
        <h2>How it works</h2>
        <p className="sub">Three simple steps.</p>
        <div className="lt-grid">
          {STEPS.map((s, i) => (
            <div className="lt-card" key={s.title}>
              <div className="lt-step-n">{i + 1}</div>
              <h3>{s.title}</h3>
              <p>{s.text}</p>
              {s.soon && (
                <p style={{ marginTop: 10 }}>
                  <Tag live={false} />
                </p>
              )}
            </div>
          ))}
        </div>
      </section>

      <section className="lt-section">
        <h2>What you get</h2>
        <p className="sub">Built for real conversations.</p>
        <div className="lt-grid">
          {FEATURES.map((f) => (
            <div className="lt-card" key={f.title}>
              <Tag live={f.live} />
              <h3>{f.title}</h3>
              <p>{f.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="lt-section">
        <h2>Languages</h2>
        <p className="sub">Planned for translation.</p>
        <div className="lt-chips">
          {LANGUAGES.map((l) => (
            <span className="lt-chip" key={l}>
              {l}
            </span>
          ))}
        </div>
      </section>

      <footer className="lt-footer">© {new Date().getFullYear()} Langtalk</footer>
    </>
  );
}

export default Main2;
import React from "react";
import pic from "../img/videolog.jpg";

// Shared layout for the Login and Register pages.
// Desktop: brand panel on the left, form on the right.
// Phone: brand banner on top, form below.
function AuthShell({ children }) {
  return (
    <div className="lt-auth">
      <aside className="lt-auth-brand">
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <img
            src={pic}
            alt=""
            width="44"
            height="44"
            style={{ borderRadius: "50%", objectFit: "cover" }}
          />
          <strong style={{ fontSize: 22 }}>Langtalk</strong>
        </div>
        <h1>
          Talk in your language.
          <br />
          They hear theirs.
        </h1>
        <p>
          Video calls between people who speak different languages — Kannada,
          Hindi, English and more.
        </p>
      </aside>
      <main className="lt-auth-form">{children}</main>
    </div>
  );
}

export default AuthShell;
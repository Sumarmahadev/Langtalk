import React, { useState } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import pic from "../img/videolog.jpg";

const LINKS = [
  { to: "/", label: "Home", end: true },
  { to: "/friends", label: "Friends" },
  { to: "/add-friend", label: "Add friend" },
  { to: "/notifications", label: "Notifications" },
];

// Responsive top bar: full links on desktop, a menu button on phones.
function Navbar({ onLogout }) {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const close = () => setOpen(false);

  const handleLogout = () => {
    close();
    navigate("/", { replace: true });
    onLogout();
  };

  return (
    <>
      <nav className="lt-nav">
        <div className="lt-nav-in">
          <Link to="/" className="lt-brand" onClick={close}>
            <img src={pic} alt="" />
            Langtalk
          </Link>

          <button
            type="button"
            className="lt-burger"
            aria-label={open ? "Close menu" : "Open menu"}
            aria-expanded={open}
            onClick={() => setOpen((o) => !o)}
          >
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              {open ? (
                <path d="M6 6l12 12M18 6L6 18" />
              ) : (
                <path d="M4 7h16M4 12h16M4 17h16" />
              )}
            </svg>
          </button>

          <div className={`lt-links ${open ? "open" : ""}`}>
            {LINKS.map((l) => (
              <NavLink
                key={l.to}
                to={l.to}
                end={l.end}
                onClick={close}
                className={({ isActive }) => "lt-link" + (isActive ? " active" : "")}
              >
                {l.label}
              </NavLink>
            ))}
            <button type="button" className="lt-link logout" onClick={handleLogout}>
              Log out
            </button>
          </div>
        </div>
      </nav>

      <Outlet />
    </>
  );
}

export default Navbar;
// Central place for URLs and WebRTC settings.
// Everything runs locally by default (backend on port 8000).
// To use another backend, create lang/.env with:
//   VITE_API_URL=http://localhost:8000

const rawApi = import.meta.env.VITE_API_URL || "http://localhost:8000";

export const API_URL = rawApi.replace(/\/$/, "");
export const WS_URL = (import.meta.env.VITE_WS_URL || API_URL).replace(/^http/, "ws");

// Your file in /public is named "ringtone.mp3.mp3". Rename it to "ringtone.mp3"
// and change this to "/ringtone.mp3" if you like.
export const RINGTONE_URL = "/ringtone.mp3.mp3";

// STUN finds your public address. TURN is only needed for calls between
// different networks. On one laptop you don't need it.
export function buildIceServers() {
  const servers = [
    { urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] },
  ];
  const turnUrl = import.meta.env.VITE_TURN_URL;
  if (turnUrl) {
    servers.push({
      urls: turnUrl.split(",").map((u) => u.trim()),
      username: import.meta.env.VITE_TURN_USER,
      credential: import.meta.env.VITE_TURN_PASS,
    });
  }
  return servers;
}
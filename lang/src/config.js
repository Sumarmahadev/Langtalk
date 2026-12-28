// Central place for URLs and WebRTC settings.
//
// Which backend does the website talk to?
//   - VITE_API_URL in lang/.env always wins. It can be a full address
//     (http://localhost:8000) or a path on the same site (/api).
//   - `npm run dev` with no setting: http://localhost:8000
//   - a production build (Docker, AWS) with no setting: the same website + "/api",
//     which the Caddy server in docker-compose forwards to the backend.
//
// Optional TURN server (for calls between different networks), in lang/.env:
//   VITE_TURN_URL=turn:your-turn-host:3478
//   VITE_TURN_USER=username
//   VITE_TURN_PASS=password

const fromEnv = (import.meta.env.VITE_API_URL || "").trim();
const defaultApi = import.meta.env.DEV ? "http://localhost:8000" : "/api";
let rawApi = fromEnv || defaultApi;

// "/api" -> "http://this-website/api" (the WebSocket needs a full address)
if (rawApi.startsWith("/")) rawApi = `${window.location.origin}${rawApi}`;

export const API_URL = rawApi.replace(/\/$/, "");
export const WS_URL = (import.meta.env.VITE_WS_URL || API_URL).replace(/^http/, "ws");

// Your file in /public is named "ringtone.mp3.mp3". Rename it to "ringtone.mp3"
// and change this to "/ringtone.mp3" if you like.
export const RINGTONE_URL = "/ringtone.mp3.mp3";

// STUN finds your public address. TURN relays media when a direct link is
// impossible (mobile data, strict office/college Wi-Fi). Without TURN, some
// calls between different networks will fail.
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
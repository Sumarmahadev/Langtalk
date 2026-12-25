v# 🌐 Langtalk

**Video calls where everyone speaks their own language.**
You speak Kannada, your friend speaks Hindi. Each of you reads (and can hear) the other in your own language, live, during the call.

> Screenshots: put your own images in a `docs/` folder and the links below will show them.
>
> | Login |Home Page | Friends | Call with live subtitles |
> |---|---|---|
> | ![Login](https://github.com/Sumarmahadev/Langtalk/blob/e0575990e0cb527e83fef9df93699b3d0ab68dd8/backend/Images/Loginpage.png) |![HomePage](https://github.com/Sumarmahadev/Langtalk/blob/a546cfe3efb65392c2494dd6d29e7892203a8d92/backend/Images/Homelang.png)| ![Friends](https://github.com/Sumarmahadev/Langtalk/blob/e0575990e0cb527e83fef9df93699b3d0ab68dd8/backend/Images/FriendsList.png) | ![Call](https://github.com/Sumarmahadev/Langtalk/blob/a546cfe3efb65392c2494dd6d29e7892203a8d92/backend/Images/call.png) |

## Features

- 📹 **Browser video calls** (WebRTC) with camera, microphone, mute and camera-off buttons
- 💬 **Live translated subtitles**: your speech is recognised, translated and shown to your friend in their language
- 🔊 **Spoken translation**: optional, a voice reads the translated text aloud
- ⌨️ **Typing box**: send a message as a subtitle without using the microphone
- 🌐 **Per-user language**: Kannada, Hindi, English, Tamil, Telugu, Marathi (change it any time on the call screen)
- 👥 **Friends**: send and accept requests, see who is **online**, call in one tap
- 📞 **Real call flow**: ringing, incoming-call screen with ringtone, accept / decline, call timer
- 🔐 **Secure login**: bcrypt-hashed passwords, signed login tokens, authenticated WebSocket
- 📱 **Responsive**: works on laptop and phone

## How it works

```mermaid
flowchart LR
  A[Speaker's browser<br/>speech recognition] -- text --> S[FastAPI backend<br/>WebSocket]
  S -- translate --> T[Translator<br/>Google / NLLB / IndicTrans2]
  T --> S
  S -- caption in friend's language --> B[Listener's browser<br/>subtitles + optional voice]
  A <-. video and audio (WebRTC, peer to peer) .-> B
```

1. Each browser opens **one WebSocket** to the backend. It is used for call signalling (offer / answer / ICE) and for subtitles.
2. Video and audio travel **directly between the two browsers** (WebRTC). The server only introduces them.
3. While you speak, the browser's speech recognition turns your voice into text and sends it to the server.
4. The server looks up both users' languages, translates the text, and sends it to your friend as a caption.
5. If your friend turned on 🔊, their browser reads the caption aloud (and pauses its own listening meanwhile, so it does not hear itself).

## Tech stack

| Part | Technology |
|---|---|
| Frontend | React 18, Vite, React Router |
| Backend | Python, FastAPI, WebSockets, Uvicorn |
| Database | PostgreSQL (psycopg2) |
| Calls | WebRTC (STUN, optional TURN) |
| Speech to text | Browser Web Speech API (Chrome / Edge) |
| Translation | `deep-translator` (Google, default) · Meta **NLLB-200** (local AI model) · AI4Bharat **IndicTrans2** (local AI model) |
| Text to speech | Browser Speech Synthesis |
| Security | bcrypt password hashes, JWT tokens, login rate limit |

## Project structure

```
Langtalk/
├── backend/
│   ├── main.py            API + WebSocket server
│   ├── security.py        password hashing and login tokens
│   ├── translator.py      translation engines (google / nllb / indictrans2)
│   ├── schema.sql         database tables
│   ├── requirements.txt
│   └── .env.example       copy to .env
└── lang/                  React app
    └── src/
        ├── App.jsx, auth.js, config.js, languages.js
        ├── context/SocketContext.jsx     the one shared WebSocket
        ├── webrtc/CallSession.js         call logic (offer/answer/ICE)
        └── components/                   Login, Register, Navbar, FriendList, Video, IncomingCall ...
```

## Run it on your computer

You need **Python 3.10+**, **Node.js (LTS)** and **PostgreSQL**.

### 1. Database
```bash
psql -U postgres -c "CREATE DATABASE data;"
psql -U postgres -d data -f backend/schema.sql
```

### 2. Backend
```bash
cd backend
python -m venv venv
venv\Scripts\activate            # Windows   (Mac/Linux: source venv/bin/activate)
pip install -r requirements.txt
copy .env.example .env           # Mac/Linux: cp .env.example .env   then edit the values
uvicorn main:app --port 8000
```

### 3. Frontend
```bash
cd lang
npm install
npm run dev
```
Open **http://localhost:5173**, create two accounts (use two tabs), make them friends, and call.

### Settings (`backend/.env`)

| Name | Meaning | Default |
|---|---|---|
| `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASS`, `DB_NAME` | PostgreSQL connection | localhost / 5432 / postgres / – / langtalk |
| `ALLOWED_ORIGINS` | Websites allowed to call the API | `http://localhost:5173` and `https://localhost:5173` |
| `TRANSLATOR` | `google`, `nllb` or `indictrans2` | `google` |
| `JWT_SECRET` | Secret for login tokens (auto-created if empty) | – |
| `TOKEN_HOURS` | How long a login lasts | `168` |

### Free AI translators (optional)
```bash
pip install transformers sentencepiece torch               # for TRANSLATOR=nllb
pip install transformers sentencepiece torch IndicTransToolkit   # for TRANSLATOR=indictrans2
```
The first start downloads the model (about 2.5 GB for NLLB). Check each model's licence before any commercial use (NLLB-200 is non-commercial).

## Test on a phone (same Wi-Fi)

Phone browsers only allow camera and microphone on **HTTPS**, so serve Vite over HTTPS and let it forward API calls to the backend:

1. `cd lang && npm install -D @vitejs/plugin-basic-ssl`
2. In `lang/vite.config.js` add `basicSsl()` to `plugins`, set `server.host = true`, and proxy `/api` (with `ws: true`) to `http://localhost:8000`, stripping the `/api` prefix.
3. In `lang/src/config.js` use `${window.location.origin}/api` as the default API address.
4. Open `https://<your-laptop-ip>:5173` on the phone and accept the certificate warning.

Use **headphones** when testing subtitles on two devices in the same room, otherwise the microphone hears the other device's speaker.

## API overview

All routes except `/register` and `/login` need the header `Authorization: Bearer <token>`.

| Method | Route | What it does |
|---|---|---|
| POST | `/register`, `/login` | Create an account, log in (returns a token) |
| POST | `/set-language` | Change my language |
| GET | `/available-users/{me}` | People I can send a request to |
| POST | `/friend-request`, `/accept-request` | Send / accept a friend request |
| GET | `/friend-requests/{me}` | Requests waiting for me |
| GET | `/friends/{me}`, `/friends-status/{me}` | My friends (the second one also says who is online) |
| POST | `/start-call`, `/end-call` | Ring a friend / end a call |
| WS | `/ws/{me}` | Signalling and captions. First message must be `{"type":"auth","token":"..."}` |

## Security notes

- Passwords are stored as **bcrypt hashes**. Old plain-text accounts are upgraded the first time they log in.
- The server takes the user's identity from the **signed token**, never from the request body, so one user cannot act as another.
- Ten wrong passwords in five minutes locks that username for a few minutes.
- The login token is kept per browser tab (`sessionStorage`).
- Before putting this on the public internet, also add HTTPS everywhere, stronger password rules and a TURN server.

## Known limits

- Speech recognition needs **Chrome or Edge**. Accuracy for Kannada depends on accent and microphone.
- Spoken translation needs a voice for that language on the device (Chrome on Android has them all; Windows may lack Kannada).
- Without a TURN server, calls between two different networks may fail. Same Wi-Fi works.
- Translation with the default engine needs internet.

## Roadmap

- [ ] Call history
- [ ] Better speech recognition for Kannada with a local Whisper model
- [ ] TURN server and Docker Compose
- [ ] Group calls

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
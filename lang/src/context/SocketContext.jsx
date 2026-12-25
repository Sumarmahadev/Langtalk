import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { WS_URL } from "../config";
import { getToken } from "../auth";

// ONE WebSocket for the whole app.
// Any component can:
//   const { send, subscribe, connected } = useSocket();
//   send({ type: "...", to: "bob" })
//   useEffect(() => subscribe((msg) => { ... }), [subscribe]);
//
// Login check: right after the socket opens we send {type:"auth", token}.
// The server answers {type:"auth_ok"}; only then is `connected` true.

const SocketContext = createContext(null);

export function SocketProvider({ user, children }) {
  const wsRef = useRef(null);
  const authedRef = useRef(false);
  const handlers = useRef(new Set());
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    if (!user) return undefined;

    let closedByUs = false;
    let retry = 0;
    let retryTimer = null;
    let pingTimer = null;

    const connect = () => {
      const ws = new WebSocket(`${WS_URL}/ws/${encodeURIComponent(user)}`);
      wsRef.current = ws;
      authedRef.current = false;

      ws.onopen = () => {
        ws.send(JSON.stringify({ type: "auth", token: getToken() }));
      };

      ws.onmessage = (event) => {
        let msg;
        try {
          msg = JSON.parse(event.data);
        } catch {
          return;
        }

        if (msg.type === "auth_ok") {
          if (wsRef.current !== ws) return;
          retry = 0;
          authedRef.current = true;
          setConnected(true);
          // keep-alive so an idle socket is not dropped
          clearInterval(pingTimer);
          pingTimer = setInterval(() => {
            if (ws.readyState === WebSocket.OPEN) {
              ws.send(JSON.stringify({ type: "ping" }));
            }
          }, 25000);
          return;
        }

        handlers.current.forEach((h) => h(msg));
      };

      ws.onclose = (event) => {
        clearInterval(pingTimer);
        if (wsRef.current === ws) {
          wsRef.current = null;
          authedRef.current = false;
          setConnected(false);
        }
        if (closedByUs) return;

        if (event.code === 4401) {
          // the server did not accept our login token: log out
          closedByUs = true;
          window.dispatchEvent(new Event("lt-unauthorized"));
          return;
        }

        const delay = Math.min(1000 * 2 ** retry, 10000);
        retry += 1;
        retryTimer = setTimeout(connect, delay);
      };

      ws.onerror = () => ws.close();
    };

    connect();

    return () => {
      closedByUs = true;
      clearTimeout(retryTimer);
      clearInterval(pingTimer);
      const ws = wsRef.current;
      wsRef.current = null;
      authedRef.current = false;
      setConnected(false);
      if (ws) ws.close();
    };
  }, [user]);

  const send = useCallback((msg) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN && authedRef.current) {
      ws.send(JSON.stringify(msg));
      return true;
    }
    return false;
  }, []);

  const subscribe = useCallback((handler) => {
    handlers.current.add(handler);
    return () => handlers.current.delete(handler);
  }, []);

  const value = useMemo(
    () => ({ send, subscribe, connected }),
    [send, subscribe, connected]
  );

  return <SocketContext.Provider value={value}>{children}</SocketContext.Provider>;
}

export function useSocket() {
  const ctx = useContext(SocketContext);
  if (!ctx) throw new Error("useSocket must be used inside <SocketProvider>");
  return ctx;
}
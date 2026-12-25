// Login token handling.
//
// The token is kept in sessionStorage, which belongs to ONE browser tab. That way
// you can be logged in as different users in different tabs at the same time
// (needed to test a call between two accounts on one computer).
//
// After login the backend gives us a token. This file remembers it and adds it
// to EVERY request that goes to the Langtalk backend (as "Authorization: Bearer ..."),
// so no other component has to change.
//
// If the backend says 401 (token missing/expired), it announces "lt-unauthorized"
// and App.jsx logs the user out.
import { API_URL } from "./config";

const KEY = "token";
let memoryToken = null; // used when the browser blocks sessionStorage

export function getToken() {
  try {
    return sessionStorage.getItem(KEY) || memoryToken;
  } catch {
    return memoryToken;
  }
}

export function setToken(token) {
  memoryToken = token || null;
  try {
    if (token) sessionStorage.setItem(KEY, token);
    else sessionStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}

if (typeof window !== "undefined" && !window.__langtalkFetchPatched) {
  window.__langtalkFetchPatched = true;
  const originalFetch = window.fetch.bind(window);

  window.fetch = async (input, init) => {
    const url =
      typeof input === "string" ? input : input instanceof URL ? input.href : input?.url || "";

    if (!url.startsWith(API_URL)) return originalFetch(input, init);

    let nextInit = init;
    const token = getToken();
    if (token) {
      const headers = new Headers((init && init.headers) || {});
      if (!headers.has("Authorization")) headers.set("Authorization", `Bearer ${token}`);
      nextInit = { ...(init || {}), headers };
    }

    const res = await originalFetch(input, nextInit);
    if (res.status === 401 && !url.endsWith("/login")) {
      window.dispatchEvent(new Event("lt-unauthorized"));
    }
    return res;
  };
}
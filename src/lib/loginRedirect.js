import { base44 } from "@/api/base44Client";

// Guards against endless login redirects (e.g. a stale saved token that keeps failing).
const KEY = "ak_login_redirects";
const WINDOW_MS = 2 * 60 * 1000;
const MAX_TRIES = 2;

const read = () => {
  const now = Date.now();
  const list = JSON.parse(sessionStorage.getItem(KEY) || "[]");
  return list.filter((t) => now - t < WINDOW_MS);
};

export const clearLoginRedirects = () => sessionStorage.removeItem(KEY);

export const clearStoredToken = () => {
  localStorage.removeItem("base44_access_token");
  localStorage.removeItem("token");
};

/** Returns false (and does not redirect) when we've already bounced to login too many times. */
export function safeRedirectToLogin(nextUrl = window.location.href) {
  const tries = read();
  if (tries.length >= MAX_TRIES) return false;
  sessionStorage.setItem(KEY, JSON.stringify([...tries, Date.now()]));
  clearStoredToken();
  base44.auth.redirectToLogin(nextUrl);
  return true;
}

/** Full reset: clear the saved sign-in and server session, then open a fresh login. */
export function resetAndLogin() {
  clearLoginRedirects();
  clearStoredToken();
  try { base44.auth.logout(); } catch { /* navigation handled below */ }
  setTimeout(() => base44.auth.redirectToLogin(window.location.href), 300);
}
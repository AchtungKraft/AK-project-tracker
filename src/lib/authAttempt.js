// Remembers (for this tab only) that we just sent the user to the platform login page,
// so when they come back still signed out we explain why instead of redirecting again.
const KEY = "ak_login_started_at";
const MAX_AGE_MS = 10 * 60 * 1000;

const readAndClear = () => {
  if (typeof window === "undefined") return false;
  const started = Number(sessionStorage.getItem(KEY) || 0);
  sessionStorage.removeItem(KEY);
  return started > 0 && Date.now() - started < MAX_AGE_MS;
};

/** True when this page load is the return trip from the login page. Read once per load. */
export const returnedFromLogin = readAndClear();

export const markLoginStarted = () => sessionStorage.setItem(KEY, String(Date.now()));

// Obsolete key from the removed redirect counter.
if (typeof window !== "undefined") sessionStorage.removeItem("ak_login_redirects");
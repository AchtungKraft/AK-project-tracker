/**
 * Lightweight capture lifecycle log for an intermittent iPhone camera-return bug.
 * Stored on this device only (last 200 events), so it survives a Safari reload.
 * Never holds photo contents, file URIs, item names, tokens or client details.
 * Set localStorage ak_debug_capture=true to also print events to the console.
 */
const KEY = 'ak_capture_log';
const MAX = 200;
let current = null;

const store = () => (typeof localStorage !== 'undefined' ? localStorage : null);
const shortId = () => Math.random().toString(36).slice(2, 10);

export function readCaptureLog() {
  try { const v = JSON.parse(store()?.getItem(KEY) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; }
}

export function logCapture(event, data = {}) {
  const entry = { t: new Date().toISOString(), s: current, e: event, ...data };
  try {
    const s = store();
    if (s) s.setItem(KEY, JSON.stringify([...readCaptureLog(), entry].slice(-MAX)));
    if (s?.getItem('ak_debug_capture') === 'true') console.info('[capture]', entry);
  } catch { /* storage full or blocked: diagnostics are best effort */ }
}

/** Starts a session id for correlation; flags a previous session that never closed (e.g. Safari reload). */
export function startCaptureSession(meta = {}) {
  const log = readCaptureLog();
  const last = [...log].reverse().find((x) => x.s);
  if (last && !log.some((x) => x.s === last.s && x.e === 'session_closed')) {
    current = null;
    logCapture('previous_session_unclosed', { previous: last.s, last_event: last.e, last_at: last.t });
  }
  current = shortId();
  logCapture('session_opened', meta);
  return current;
}

export function endCaptureSession(reason) {
  logCapture('session_closed', { reason });
  current = null;
}

export const shortKey = (key) => String(key || '').slice(0, 8);
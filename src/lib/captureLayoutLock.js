/**
 * While a capture session is open, the app shell must not swap between its phone and desktop
 * layouts. That swap remounts the whole page (and the Capture dialog with it), which happens
 * when an iPhone returns from the camera in landscape (852px+ wide on most models).
 */
let holds = 0;
const listeners = new Set();

/** Holds the current layout. Returns a release function (safe to call once). */
export function holdLayout() {
  holds += 1;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    holds = Math.max(0, holds - 1);
    if (!holds) listeners.forEach((fn) => fn());
  };
}

export const isLayoutHeld = () => holds > 0;

/** Called when the last hold is released, so a deferred layout change can apply. */
export function onLayoutRelease(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
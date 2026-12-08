import { useEffect, useState } from "react";
import { logCapture, startCaptureSession } from "@/lib/captureDiagnostics";

/** Opens a diagnostics session and records focus, visibility, page and size changes while capture is open. */
export function useCaptureLifecycleLog(meta) {
  const [sessionId] = useState(() => startCaptureSession(meta));
  useEffect(() => {
    let t = null;
    const vis = () => logCapture('visibility', { state: document.visibilityState });
    const focus = () => logCapture('window_focus');
    const blur = () => logCapture('window_blur');
    const hide = (e) => logCapture('pagehide', { persisted: !!e.persisted });
    const show = (e) => logCapture('pageshow', { persisted: !!e.persisted });
    const resize = () => { clearTimeout(t); t = setTimeout(() => logCapture('resize', { w: window.innerWidth, h: window.innerHeight }), 400); };
    logCapture('dialog_mounted', { w: window.innerWidth, h: window.innerHeight });
    document.addEventListener('visibilitychange', vis);
    window.addEventListener('focus', focus);
    window.addEventListener('blur', blur);
    window.addEventListener('pagehide', hide);
    window.addEventListener('pageshow', show);
    window.addEventListener('resize', resize);
    return () => {
      clearTimeout(t);
      document.removeEventListener('visibilitychange', vis);
      window.removeEventListener('focus', focus);
      window.removeEventListener('blur', blur);
      window.removeEventListener('pagehide', hide);
      window.removeEventListener('pageshow', show);
      window.removeEventListener('resize', resize);
      logCapture('dialog_unmounted');
    };
  }, []);
  return sessionId;
}
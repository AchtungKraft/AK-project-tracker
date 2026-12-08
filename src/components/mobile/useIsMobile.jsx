import { useState, useEffect } from 'react';
import { isLayoutHeld, onLayoutRelease } from '@/lib/captureLayoutLock';
import { logCapture } from '@/lib/captureDiagnostics';

/**
 * MOBILE_BREAKPOINT — single source of truth for mobile vs desktop.
 *
 * Desktop: >= 768px  (includes large iPads — 1024×768 portrait, 1024×1366 landscape)
 * Mobile:  <  768px  (phones only)
 *
 * There is intentionally NO tablet tier. Large iPads always receive the
 * desktop rendering path. This matches the Tailwind `md:` breakpoint (768px)
 * and the sidebar component at hooks/use-mobile.jsx.
 *
 * While a photo capture session is open the value is held (see captureLayoutLock): switching
 * layouts remounts the page, which closed the Capture dialog when an iPhone came back from the
 * camera in landscape. The change applies as soon as the capture closes.
 */
const MOBILE_BREAKPOINT = 768;
const measure = () => typeof window !== 'undefined' && window.innerWidth < MOBILE_BREAKPOINT;

export function useIsMobile() {
  // Measured on first render, so phones don't mount the desktop layout first and then remount.
  const [isMobile, setIsMobile] = useState(measure);

  useEffect(() => {
    let applied = measure();
    let deferredLogged = false;
    const checkMobile = () => {
      const width = window.innerWidth;
      const next = width < MOBILE_BREAKPOINT;
      if (isLayoutHeld()) {
        if (next !== applied && !deferredLogged) { deferredLogged = true; logCapture('layout_switch_deferred', { w: width }); }
        return;
      }
      deferredLogged = false;
      applied = next;
      setIsMobile(next);

      // Diagnostic logging — temporary, remove after iPad validation
      if (import.meta.env.DEV || localStorage.getItem('ak_debug_viewport') === 'true') {
        console.log(`[VIEWPORT] ${width}×${window.innerHeight} → ${next ? 'MOBILE' : 'DESKTOP'} (breakpoint: ${MOBILE_BREAKPOINT}px)`);
      }
    };
    checkMobile();

    window.addEventListener('resize', checkMobile);
    const offRelease = onLayoutRelease(checkMobile);
    return () => { window.removeEventListener('resize', checkMobile); offRelease(); };
  }, []);

  return isMobile;
}

export default useIsMobile;
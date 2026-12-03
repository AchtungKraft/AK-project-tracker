import { useCallback, useEffect, useRef, useState } from "react";

const KEY = 'ak_storage_sidebar_width';
const MIN = 200, MAX = 440, DEFAULT = 260;

/** Desktop location sidebar with a drag handle; width is remembered on this device. */
export default function ResizableSidebar({ children }) {
  const [width, setWidth] = useState(() => {
    const n = Number(localStorage.getItem(KEY));
    return n >= MIN && n <= MAX ? n : DEFAULT;
  });
  const drag = useRef(null);

  const onMove = useCallback((e) => {
    if (!drag.current) return;
    setWidth(Math.min(MAX, Math.max(MIN, drag.current.w + e.clientX - drag.current.x)));
  }, []);
  const onUp = useCallback(() => { drag.current = null; document.body.style.userSelect = ''; }, []);
  useEffect(() => {
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => { window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerup', onUp); };
  }, [onMove, onUp]);
  useEffect(() => { localStorage.setItem(KEY, String(width)); }, [width]);

  return (
    <div className="relative shrink-0 border-r border-gray-800 bg-black/20" style={{ width }}>
      {children}
      <div role="separator" aria-orientation="vertical" aria-label="Resize location list" title="Drag to resize"
        onPointerDown={(e) => { drag.current = { x: e.clientX, w: width }; document.body.style.userSelect = 'none'; }}
        onDoubleClick={() => setWidth(DEFAULT)}
        className="absolute top-0 right-0 h-full w-1.5 cursor-col-resize hover:bg-red-700/40 active:bg-red-600/50 z-10" />
    </div>
  );
}
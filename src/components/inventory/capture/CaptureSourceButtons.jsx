import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Camera, Images, ScanText } from "lucide-react";

/**
 * Camera-first photo sources. "Capture Part Number / Text" opens the same native camera and
 * flags only the resulting photo for text recognition; Take Photo and the library never do.
 * onPickStart(source) runs as the native picker opens; onPickEnd(source, count) when it returns
 * (count 0 = cancelled). Each input is cleared after reading, so the same input works every time.
 */
export default function CaptureSourceButtons({ onFiles, onPickStart, onPickEnd, disabled, takeLabel = 'Take Photo' }) {
  const cameraRef = useRef(null);
  const textRef = useRef(null);
  const libraryRef = useRef(null);

  // Safari 16.4+ reports a cancelled picker with a native "cancel" event (React has no prop for it).
  useEffect(() => {
    const pairs = [[cameraRef, 'camera'], [textRef, 'text'], [libraryRef, 'library']];
    const offs = pairs.map(([ref, source]) => {
      const el = ref.current;
      const fn = () => onPickEnd?.(source, 0);
      el?.addEventListener('cancel', fn);
      return () => el?.removeEventListener('cancel', fn);
    });
    return () => offs.forEach((off) => off());
  }, [onPickEnd]);

  const pick = (source, opts) => (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    onPickEnd?.(source, files.length, files);
    if (files.length) onFiles(files, opts);
  };
  const open = (ref, source) => () => { onPickStart?.(source); ref.current?.click(); };

  return (
    <>
      <input ref={cameraRef} hidden type="file" accept="image/*" capture="environment" onChange={pick('camera')} />
      <input ref={textRef} hidden type="file" accept="image/*" capture="environment" onChange={pick('text', { ocr: true })} />
      <input ref={libraryRef} hidden type="file" accept="image/*" multiple onChange={pick('library')} />
      <Button onClick={open(cameraRef, 'camera')} disabled={disabled}
        className="w-full h-20 text-lg gap-3 bg-red-600 hover:bg-red-700">
        <Camera className="w-7 h-7" /> {takeLabel}
      </Button>
      <div className="grid grid-cols-2 gap-2">
        <Button variant="outline" onClick={open(textRef, 'text')} disabled={disabled}
          className="h-14 gap-2 border-sky-700 text-sky-200 whitespace-normal leading-tight text-left">
          <ScanText className="w-5 h-5" /> Capture Part Number / Text
        </Button>
        <Button variant="outline" onClick={open(libraryRef, 'library')} disabled={disabled}
          className="h-14 gap-2 border-gray-700 text-gray-200">
          <Images className="w-5 h-5" /> Add From Library
        </Button>
      </div>
    </>
  );
}
import { useRef } from "react";
import { Button } from "@/components/ui/button";
import { Camera, Images, ScanText } from "lucide-react";

/**
 * Camera-first photo sources. "Capture Part Number / Text" opens the same native camera and
 * flags only the resulting photo for text recognition; Take Photo and the library never do.
 */
export default function CaptureSourceButtons({ onFiles, disabled, takeLabel = 'Take Photo' }) {
  const cameraRef = useRef(null);
  const textRef = useRef(null);
  const libraryRef = useRef(null);
  const pick = (opts) => (e) => { onFiles(e.target.files, opts); e.target.value = ''; };
  return (
    <>
      <input ref={cameraRef} hidden type="file" accept="image/*" capture="environment" onChange={pick()} />
      <input ref={textRef} hidden type="file" accept="image/*" capture="environment" onChange={pick({ ocr: true })} />
      <input ref={libraryRef} hidden type="file" accept="image/*" multiple onChange={pick()} />
      <Button onClick={() => cameraRef.current?.click()} disabled={disabled}
        className="w-full h-20 text-lg gap-3 bg-red-600 hover:bg-red-700">
        <Camera className="w-7 h-7" /> {takeLabel}
      </Button>
      <div className="grid grid-cols-2 gap-2">
        <Button variant="outline" onClick={() => textRef.current?.click()} disabled={disabled}
          className="h-14 gap-2 border-sky-700 text-sky-200 whitespace-normal leading-tight text-left">
          <ScanText className="w-5 h-5" /> Capture Part Number / Text
        </Button>
        <Button variant="outline" onClick={() => libraryRef.current?.click()} disabled={disabled}
          className="h-14 gap-2 border-gray-700 text-gray-200">
          <Images className="w-5 h-5" /> Add From Library
        </Button>
      </div>
    </>
  );
}
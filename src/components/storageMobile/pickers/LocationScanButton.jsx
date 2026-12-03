import { useState } from "react";
import { ScanLine } from "lucide-react";
import { Button } from "@/components/ui/button";
import QRScanner from "@/components/inventory/QRScanner";

/** Inline camera for scanning a shelf/bin QR inside a picker. */
export default function LocationScanButton({ onScan, error, onStart }) {
  const [on, setOn] = useState(false);
  if (on) {
    return (
      <div className="h-[50vh] rounded-xl overflow-hidden bg-black">
        <QRScanner className="h-full" onClose={() => setOn(false)} onScan={(t) => { setOn(false); onScan(t); }} />
      </div>
    );
  }
  return (
    <div>
      <Button type="button" variant="outline" onClick={() => { onStart?.(); setOn(true); }} className="w-full h-12 gap-2">
        <ScanLine className="w-5 h-5" /> Scan location QR
      </Button>
      {error && <p className="text-xs text-amber-400 mt-1.5">{error}</p>}
    </div>
  );
}
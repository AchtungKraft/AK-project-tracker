import { Link } from "react-router-dom";
import { ScanLine, Search, Camera, ArrowRightLeft, MapPin, Printer } from "lucide-react";

const tile = "flex flex-col items-start justify-between gap-3 rounded-2xl border p-4 min-h-[104px] lg:min-h-0 lg:flex-row lg:items-center lg:justify-start lg:p-3 text-left active:scale-[0.98] transition-transform";

/** The everyday Storage actions, sized for thumbs on small iPhones. */
export default function StorageHomeActions({ onScan, onPrint, onFind }) {
  return (
    <div className="grid grid-cols-2 gap-3">
      <button onClick={() => onScan()} className={`${tile} border-red-700 bg-red-600 text-white`}>
        <ScanLine className="w-7 h-7 lg:w-5 lg:h-5 shrink-0" />
        <span className="text-base font-semibold leading-tight">Scan Tote</span>
      </button>
      {onFind ? <button onClick={onFind} className={`${tile} border-gray-700 bg-gray-900 text-white`}><Search className="w-7 h-7 lg:w-5 lg:h-5 shrink-0 text-gray-300"/><span className="text-base font-semibold leading-tight">Find Storage</span></button> : <Link to="/storage/find" className={`${tile} border-gray-700 bg-gray-900 text-white`}>
        <Search className="w-7 h-7 lg:w-5 lg:h-5 shrink-0 text-gray-300" />
        <span className="text-base font-semibold leading-tight">Find Storage</span>
      </Link>}
      <button onClick={() => onScan('capture')} className={`${tile} border-gray-700 bg-gray-900 text-white`}>
        <Camera className="w-7 h-7 lg:w-5 lg:h-5 shrink-0 text-gray-300" />
        <span className="text-base font-semibold leading-tight">Quick Capture</span>
      </button>
      <button onClick={() => onScan('move')} className={`${tile} border-gray-700 bg-gray-900 text-white`}>
        <ArrowRightLeft className="w-7 h-7 lg:w-5 lg:h-5 shrink-0 text-gray-300" />
        <span className="text-base font-semibold leading-tight">Move / Put Away</span>
      </button>
      <Link to="/storage/locations" className={`${tile} border-gray-700 bg-gray-900 text-white`}>
        <MapPin className="w-7 h-7 lg:w-5 lg:h-5 shrink-0 text-gray-300" />
        <span className="text-base font-semibold leading-tight">Manage Locations</span>
      </Link>
      <button onClick={onPrint} className={`${tile} border-gray-700 bg-gray-900 text-white`}>
        <Printer className="w-7 h-7 lg:w-5 lg:h-5 shrink-0 text-gray-300" />
        <span className="text-base font-semibold leading-tight">Print Stickers</span>
      </button>
    </div>
  );
}
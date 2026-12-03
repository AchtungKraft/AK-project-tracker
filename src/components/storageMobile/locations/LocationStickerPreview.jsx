import { MapPin } from "lucide-react";

/** On-screen look-alike of the location sticker (the PDF is what prints). */
export default function LocationStickerPreview({ labels }) {
  return (
    <div className="grid grid-cols-2 gap-2">
      {labels.map((l) => (
        <div key={l.id} className="rounded-sm border-[3px] border-black bg-white text-black overflow-hidden">
          <div className="bg-black px-2 py-1 flex items-center justify-between border-b-4 border-red-600">
            <span className="text-[10px] font-bold tracking-wide text-white">STORAGE LOCATION</span>
            <span className="text-[6px] text-white">ÄCHTUNG KRAFT</span>
          </div>
          <div className="flex gap-2 p-2 min-h-[64px]">
            <div className="w-12 h-12 shrink-0 bg-[repeating-conic-gradient(#000_0_25%,#fff_0_50%)] bg-[length:8px_8px]" aria-hidden="true" />
            <div className="min-w-0">
              <p className="text-[11px] font-extrabold uppercase leading-tight break-words">{l.name}</p>
              {l.path && <p className="text-[8px] text-gray-600 mt-0.5 flex gap-0.5"><MapPin className="w-2 h-2 mt-0.5 shrink-0" />{l.path}</p>}
            </div>
          </div>
          <div className="border-t-2 border-black px-2 py-0.5 flex justify-between items-center">
            <span className="font-mono text-[9px] font-bold">{l.short_code}</span>
            <span className="text-[6px] font-bold">SCAN TO VIEW OR PUT AWAY</span>
          </div>
        </div>
      ))}
    </div>
  );
}
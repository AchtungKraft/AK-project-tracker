import { useMemo } from "react";
import { ScanText } from "lucide-react";
import IdentifierChips from "@/components/inventory/photos/ocr/IdentifierChips";
import PhotoThumb from "@/components/inventory/photos/PhotoThumb";

/**
 * Recognized text across this item's photos. Identifiers repeated on several photos are shown once;
 * each photo's own text stays listed with its source photo (tap to open it).
 */
export default function ItemRecognizedText({ photos, onOpen }) {
  const read = photos.map((p, i) => ({ p, i })).filter(({ p }) => p.ocr_corrected_text || p.ocr_text || p.ocr_identifiers?.length);
  const identifiers = useMemo(() => {
    const seen = new Map();
    read.forEach(({ p }) => (p.ocr_identifiers || []).forEach((id) => { if (!seen.has(id.normalized)) seen.set(id.normalized, id); }));
    return [...seen.values()];
  }, [read]);
  if (!read.length) return null;
  return (
    <section className="space-y-2 rounded-lg border border-gray-800 bg-gray-900/40 p-3" aria-label="Recognized text">
      <h3 className="flex items-center gap-1.5 text-sm font-semibold text-white"><ScanText className="w-4 h-4 text-gray-400" />Recognized Text</h3>
      <IdentifierChips identifiers={identifiers} />
      <div className="space-y-1.5">
        {read.map(({ p, i }) => (
          <button key={p.id} type="button" onClick={() => onOpen(i)} className="flex w-full items-start gap-2 rounded border border-gray-800 p-1.5 text-left active:bg-gray-800">
            <span className="relative h-12 w-12 shrink-0 overflow-hidden rounded bg-gray-900"><PhotoThumb photo={p} iconClass="w-4 h-4" /></span>
            <span className="min-w-0 flex-1 whitespace-pre-wrap break-words font-mono text-[11px] text-gray-200 line-clamp-4">
              {p.ocr_corrected_text || p.ocr_text || p.ocr_identifiers.map((x) => x.value).join(' · ')}
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}
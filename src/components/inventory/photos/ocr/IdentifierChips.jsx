import { Link } from "react-router-dom";
import { Copy, Search } from "lucide-react";
import { toast } from "@/lib/notify";
import { copyText, partsSearchUrl } from "@/lib/photoOcrApi";

const KIND = { part_number: 'Possible part no.', manufacturer: 'Maker', serial: 'Serial', other: 'Marking' };

/** Candidate identifiers (not verified catalog matches): copy one, or search Parts Tracker with it. */
export default function IdentifierChips({ identifiers }) {
  if (!identifiers?.length) return null;
  const copy = (v) => copyText(v).then(() => toast.success(`Copied ${v}`)).catch(() => toast.error('Copy failed'));
  return (
    <div className="space-y-1">
      {identifiers.map((i) => (
        <div key={i.normalized || i.value} className="flex items-center gap-1.5 rounded border border-gray-800 bg-gray-900/70 pl-2">
          <span className="text-[10px] uppercase tracking-wide text-gray-500 shrink-0">{KIND[i.kind] || KIND.other}</span>
          <span className="flex-1 min-w-0 truncate font-mono text-xs text-white">{i.value}</span>
          <button type="button" onClick={() => copy(i.value)} aria-label={`Copy ${i.value}`}
            className="h-8 w-8 shrink-0 flex items-center justify-center text-gray-300 active:bg-gray-800"><Copy className="w-3.5 h-3.5" /></button>
          <Link to={partsSearchUrl(i.value)} aria-label={`Search Parts Tracker for ${i.value}`}
            className="h-8 w-8 shrink-0 flex items-center justify-center text-blue-300 active:bg-gray-800"><Search className="w-3.5 h-3.5" /></Link>
        </div>
      ))}
      <p className="text-[10px] text-gray-500">Candidates read from the photo, not verified catalog matches.</p>
    </div>
  );
}
import { Link } from "react-router-dom";
import { ScanText } from "lucide-react";
import { toteUrl } from "@/lib/storageMobileApi";

/** Search hit inside a photo's recognized text: opens the item (or the tote's photos for an unsorted photo). */
export default function PhotoTextMatch({ tote, match }) {
  const to = match.item_id ? `${toteUrl(tote.id)}&item=${encodeURIComponent(match.item_id)}` : `${toteUrl(tote.id)}&view=photos`;
  return (
    <Link to={to} className="-mt-1 flex items-center gap-2 rounded-b-xl border border-t-0 border-gray-800 bg-gray-900/30 px-3 py-2 active:bg-gray-800 min-w-0">
      <span className="h-10 w-10 shrink-0 overflow-hidden rounded bg-gray-800 flex items-center justify-center">
        {match.thumb_url ? <img src={match.thumb_url} alt="" className="h-full w-full object-cover" /> : <ScanText className="w-4 h-4 text-gray-500" />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-mono text-xs text-sky-200">{match.snippet}</span>
        <span className="block truncate text-[11px] text-gray-400">{match.item_name ? `In ${match.item_name}` : 'Unsorted photo'}</span>
      </span>
    </Link>
  );
}
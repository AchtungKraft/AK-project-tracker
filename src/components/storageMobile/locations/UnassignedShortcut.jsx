import { Link } from "react-router-dom";
import { ChevronRight, Inbox } from "lucide-react";
import { locationUrl } from "@/lib/storageLocationsApi";

/** Quick way to the canonical Unassigned location (totes waiting to be put away). */
export default function UnassignedShortcut({ locations }) {
  const u = locations.find((l) => l.system_key === 'unassigned');
  if (!u) return null;
  const n = u.tote_count || 0;
  return (
    <Link to={locationUrl(u.id)} className="flex items-center gap-3 rounded-xl border border-amber-800/40 bg-amber-950/20 px-4 min-h-[52px]">
      <Inbox className="w-5 h-5 text-amber-400 shrink-0" />
      <span className="flex-1 text-sm text-amber-100">Unassigned totes</span>
      <span className="text-xs font-semibold text-amber-200">{n}</span>
      <ChevronRight className="w-4 h-4 text-amber-400/70" />
    </Link>
  );
}
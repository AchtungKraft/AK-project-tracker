import { Link } from "react-router-dom";
import { ChevronRight, Package } from "lucide-react";
import { toteUrl } from "@/lib/storageMobileApi";

/** Totes currently stored at a location; each opens the tote screen. */
export default function LocationTotesList({ totes }) {
  if (!totes.length) return <p className="rounded-xl border border-gray-800 bg-gray-900 p-4 text-sm text-gray-400">No totes stored here.</p>;
  return (
    <div className="rounded-xl border border-gray-800 bg-gray-900 divide-y divide-gray-800 overflow-hidden">
      {totes.map((t) => (
        <Link key={t.id} to={toteUrl(t.id)} className="flex items-center gap-3 px-4 min-h-[60px] py-2 active:bg-gray-800">
          <Package className="w-5 h-5 shrink-0" style={{ color: t.color || '#9ca3af' }} />
          <div className="flex-1 min-w-0">
            <p className="text-sm text-white truncate"><span className="font-mono font-semibold">{t.short_code || 'Tote'}</span>{t.name && t.name !== t.short_code ? ` · ${t.name}` : ''}</p>
            <p className="text-xs text-gray-400 truncate">{[t.client_name, t.project_name].filter(Boolean).join(' · ') || 'No owner set'}</p>
          </div>
          <ChevronRight className="w-4 h-4 text-gray-500 shrink-0" />
        </Link>
      ))}
    </div>
  );
}
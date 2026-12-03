import { Box, Image, Package, RotateCcw, Loader2 } from "lucide-react";
import { format } from "date-fns";
import { Button } from "@/components/ui/button";

const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const KIND = {
  container_delete: { icon: Box, label: 'Tote / Box' },
  content_delete: { icon: Package, label: 'Content' },
  photo_delete: { icon: Image, label: 'Photos' },
};

function whatText(r) {
  if (r.type === 'container_delete') return `${r.tote_name} · ${plural(r.items, 'item')}, ${plural(r.photos, 'photo')}`;
  if (r.type === 'content_delete') return `${r.item_name || 'Item'} · ${r.photo_mode === 'delete' ? plural(r.photos, 'photo') + ' deleted too' : 'photos were kept in Unsorted'}`;
  return `${plural(r.photos, 'photo')} from ${r.tote_name}`;
}

/** One deletion in Recently Deleted. */
export default function DeletedRow({ row, busy, onRestore }) {
  const { icon: Icon, label } = KIND[row.type] || KIND.photo_delete;
  return (
    <li className="flex items-start gap-3 rounded-lg border border-gray-800 bg-gray-900/60 p-3">
      <Icon className="mt-0.5 h-5 w-5 shrink-0 text-gray-400" />
      <div className="min-w-0 flex-1 space-y-0.5">
        <p className="text-[11px] uppercase tracking-wide text-gray-500">{label}{row.short_code ? ` · ${row.short_code}` : ''}</p>
        <p className="text-sm text-white break-words">{whatText(row)}</p>
        <p className="text-xs text-gray-400">Deleted {row.deleted_at ? format(new Date(row.deleted_at), 'MMM d, yyyy h:mm a') : ''} by {row.deleted_by}</p>
        {row.blocked_reason && <p className="text-xs text-amber-300">{row.blocked_reason}</p>}
      </div>
      <Button size="sm" variant="outline" onClick={() => onRestore(row)} disabled={busy || !!row.blocked_reason} className="h-10 shrink-0 gap-1.5">
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <RotateCcw className="h-4 w-4" />} Restore
      </Button>
    </li>
  );
}
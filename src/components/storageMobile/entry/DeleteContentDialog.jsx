import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, Inbox, Loader2, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import OrganizeSheet from "@/components/inventory/photos/organize/OrganizeSheet";
import { useOrganizeRunner } from "@/components/inventory/photos/organize/useOrganizeRunner";
import { newOpKey } from "@/lib/photoOrganizeApi";
import { deleteContent, fetchDeletionPreview } from "@/lib/storageDeletionApi";

const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

/** Delete Content: removes one documented item. Staff choose what happens to its photos. */
export default function DeleteContentDialog({ toteId, entryId, onClose, onDone }) {
  const [opKey] = useState(newOpKey);
  const [mode, setMode] = useState('keep_unsorted');
  const { busy, run } = useOrganizeRunner(toteId, onDone);
  const { data: p, isLoading, error } = useQuery({
    queryKey: ['storageDeletePreview', 'content', toteId, entryId],
    queryFn: () => fetchDeletionPreview(toteId, 'content', { entry_id: entryId }), retry: false, staleTime: 0,
  });
  const blocked = !p || p.blockers.length > 0;
  const options = [
    { key: 'keep_unsorted', icon: Inbox, label: 'Keep photos in Unsorted', text: 'Only the item entry is deleted. Its photos stay in this tote.' },
    { key: 'delete', icon: Trash2, label: 'Delete photos too', text: 'The photos are removed from active views. Records and files are kept.' },
  ];
  return (
    <OrganizeSheet title="Delete Content" description={p ? p.name : 'Checking…'} busy={busy} confirmLabel="Delete Content"
      confirmDisabled={blocked} onClose={onClose}
      onConfirm={() => run(() => deleteContent(toteId, entryId, mode, opKey), `Deleted "${p.name}"`)}>
      {isLoading && <p className="flex items-center gap-2 text-sm text-gray-400"><Loader2 className="w-4 h-4 animate-spin" /> Checking…</p>}
      {error && <p className="text-xs text-red-300">{error.message}</p>}
      {p && <>
        <ul className="space-y-0.5 rounded border border-gray-800 bg-gray-900/50 p-2 text-xs text-gray-300">
          <li>{plural(p.photo_count, 'photo')}</li>
          <li>{p.identified ? `Identified as ${p.part_name}` : 'Not identified as a part'}</li>
          <li>{p.inventory_linked ? 'Linked to Parts Tracker inventory' : 'No Parts Tracker inventory linked'}</li>
          {p.client_owned && <li className="text-amber-300">Client-owned documentation</li>}
        </ul>
        {p.blockers.map((b) => (
          <p key={b} className="flex gap-1.5 rounded border border-red-800/60 bg-red-950/30 p-2 text-xs text-red-200">
            <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" /><span>{b}</span>
          </p>
        ))}
        {!blocked && p.photo_count > 0 && (
          <div className="space-y-2" role="radiogroup">
            {options.map(({ key, icon: Icon, label, text }) => (
              <button key={key} type="button" role="radio" aria-checked={mode === key} onClick={() => setMode(key)}
                className={cn("w-full flex gap-3 text-left rounded-md border p-3", mode === key ? "border-red-500 bg-red-950/30" : "border-gray-800 bg-gray-900/40")}>
                <Icon className="w-5 h-5 mt-0.5 text-gray-300 shrink-0" />
                <span><span className="block text-sm font-medium text-gray-100">{label}</span><span className="block text-xs text-gray-400">{text}</span></span>
              </button>
            ))}
          </div>
        )}
        {!blocked && <p className="text-[11px] text-gray-500">The entry is kept in history. Inventory, reservations, project parts and stock history are never changed.</p>}
      </>}
    </OrganizeSheet>
  );
}
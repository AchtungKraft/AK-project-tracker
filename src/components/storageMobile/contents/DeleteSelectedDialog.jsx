import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Inbox, Loader2, ShieldCheck, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import OrganizeSheet from "@/components/inventory/photos/organize/OrganizeSheet";
import { useOrganizeRunner } from "@/components/inventory/photos/organize/useOrganizeRunner";
import { newOpKey } from "@/lib/photoOrganizeApi";
import { deleteContent, deletePhotos, fetchDeletionPreview } from "@/lib/storageDeletionApi";
import { runSelectionDelete, splitSelection } from "./deleteSelection";

const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const MODES = [
  { key: 'keep_unsorted', icon: Inbox, label: 'Keep their photos in Unsorted' },
  { key: 'delete', icon: Trash2, label: 'Delete their photos too' },
];

/** Delete Selected from Contents: unsorted photos plus whole items, through storageDeletion. */
export default function DeleteSelectedDialog({ toteId, photos, entries, onClose, onDone }) {
  const qc = useQueryClient();
  const [opKey] = useState(newOpKey);
  const [mode, setMode] = useState('keep_unsorted');
  const [ack, setAck] = useState(false);
  const { busy, run } = useOrganizeRunner(toteId, onDone);
  const photoIds = photos.map((p) => p.id);
  const { data, isLoading, error } = useQuery({
    queryKey: ['storageDeletePreview', 'selection', toteId, photoIds.join(','), entries.map((e) => e.id).join(',')],
    queryFn: async () => {
      if (photoIds.length) await fetchDeletionPreview(toteId, 'photos', { photo_ids: photoIds });
      const previews = await Promise.all(entries.map(async (e) => ({ id: e.id, ...(await fetchDeletionPreview(toteId, 'content', { entry_id: e.id })) })));
      return splitSelection(previews);
    },
    retry: false, staleTime: 0,
  });
  const eligible = data?.eligible || [];
  const blocked = data?.blocked || [];
  const count = photoIds.length + eligible.length;
  const withPhotos = eligible.some((e) => e.photo_count > 0);
  const confirm = () => run(async () => {
    const r = await runSelectionDelete({ api: { deletePhotos, deleteContent }, toteId, photoIds, entries: eligible, photoMode: mode, opKey });
    if (r.failed) {
      await qc.invalidateQueries({ queryKey: ['storagePhotoGrid', toteId] });
      throw new Error(`Stopped at ${r.failed.name}: ${r.failed.error} Try again to continue; finished deletions are not repeated.`);
    }
    return r;
  }, (r) => `Deleted ${[r.photos && plural(r.photos, 'photo'), r.entries && plural(r.entries, 'item')].filter(Boolean).join(' and ')}`);

  return (
    <OrganizeSheet title={`Delete Selected (${photoIds.length + entries.length})`} busy={busy}
      description={[photoIds.length && plural(photoIds.length, 'unsorted photo'), entries.length && plural(entries.length, 'item')].filter(Boolean).join(' · ')}
      confirmLabel={count ? `Delete ${count}` : 'Nothing to delete'} confirmDisabled={!data || !count || (blocked.length > 0 && !ack)}
      onClose={onClose} onConfirm={confirm}>
      {isLoading && <p className="flex items-center gap-2 text-sm text-gray-400"><Loader2 className="w-4 h-4 animate-spin" /> Checking…</p>}
      {error && <p className="flex gap-1.5 rounded border border-red-800/60 bg-red-950/30 p-2 text-xs text-red-200"><AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" /><span>{error.message}</span></p>}
      {data && <>
        {count > 0 && (
          <div className="rounded border border-red-900/60 bg-red-950/20 p-2 text-xs text-gray-200 space-y-0.5">
            <p className="font-semibold text-red-200">Will be deleted</p>
            {photoIds.length > 0 && <p>{plural(photoIds.length, 'unsorted photo')}</p>}
            {eligible.map((e) => <p key={e.id} className="truncate">{e.name} · {plural(e.photo_count, 'photo')}</p>)}
          </div>
        )}
        {blocked.length > 0 && (
          <div className="rounded border border-amber-800/60 bg-amber-950/20 p-2 text-xs space-y-1">
            <p className="flex items-center gap-1.5 font-semibold text-amber-200"><ShieldCheck className="w-3.5 h-3.5" /> Protected, will not be deleted</p>
            {blocked.map((e) => <p key={e.id} className="text-amber-100"><span className="font-medium">{e.name}</span>: {e.blockers[0]}</p>)}
            {count > 0 && (
              <label className="flex items-start gap-2 pt-1 text-gray-200">
                <input type="checkbox" checked={ack} onChange={(ev) => setAck(ev.target.checked)} className="mt-0.5" />
                <span>Delete only the {plural(count, 'eligible record')} and leave the protected {blocked.length === 1 ? 'item' : 'items'} in place.</span>
              </label>
            )}
          </div>
        )}
        {withPhotos && (
          <div className="space-y-1.5" role="radiogroup" aria-label="Photos of deleted items">
            {MODES.map(({ key, icon: Icon, label }) => (
              <button key={key} type="button" role="radio" aria-checked={mode === key} onClick={() => setMode(key)}
                className={cn("w-full flex items-center gap-2 rounded-md border p-2.5 text-left text-sm", mode === key ? "border-red-500 bg-red-950/30" : "border-gray-800 bg-gray-900/40")}>
                <Icon className="w-4 h-4 shrink-0 text-gray-300" />{label}
              </button>
            ))}
          </div>
        )}
        <p className="text-[11px] text-gray-500">Records and files are kept for history and appear in Recently Deleted. Inventory, reservations and purchasing are not changed.</p>
      </>}
    </OrganizeSheet>
  );
}
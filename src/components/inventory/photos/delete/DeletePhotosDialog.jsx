import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, Loader2 } from "lucide-react";
import OrganizeSheet from "../organize/OrganizeSheet";
import { useOrganizeRunner } from "../organize/useOrganizeRunner";
import { newOpKey } from "@/lib/photoOrganizeApi";
import { deletePhotos, fetchDeletionPreview } from "@/lib/storageDeletionApi";

const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

/** Delete Photo(s): removes photos from every active view. The files and records are kept. */
export default function DeletePhotosDialog({ containerId, photos, onClose, onDone }) {
  const [opKey] = useState(newOpKey);
  const ids = photos.map((p) => p.id);
  const { busy, run } = useOrganizeRunner(containerId, onDone);
  const { data: plan, isLoading, error } = useQuery({
    queryKey: ['storageDeletePreview', 'photos', containerId, ids.join(',')],
    queryFn: () => fetchDeletionPreview(containerId, 'photos', { photo_ids: ids }), retry: false, staleTime: 0,
  });
  const label = photos.length === 1 ? 'Delete Photo' : `Delete ${photos.length} Photos`;
  return (
    <OrganizeSheet title={label} description={`${plural(photos.length, 'photo')} selected.`} busy={busy}
      confirmLabel={label} confirmDisabled={!plan} onClose={onClose}
      onConfirm={() => run(() => deletePhotos(containerId, ids, opKey), (r) => `Deleted ${plural(r.deleted_photos, 'photo')}`)}>
      {isLoading && <p className="flex items-center gap-2 text-sm text-gray-400"><Loader2 className="w-4 h-4 animate-spin" /> Checking…</p>}
      {error && (
        <p className="flex gap-1.5 rounded border border-red-800/60 bg-red-950/30 p-2 text-xs text-red-200">
          <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" /><span>{error.message}</span>
        </p>
      )}
      {plan && (
        <div className="space-y-1.5 text-xs text-gray-300">
          <p>The photos disappear from this tote, its counts and search. Their records and files are kept for history, and other records that use the same file are not affected.</p>
          {plan.retire.length > 0 && (
            <p className="rounded border border-gray-700 bg-gray-900/60 p-2">
              {plan.retire.map((r) => r.name).join(', ')} will have no photos left and will be retired from this tote.
            </p>
          )}
          {plan.tracked_items?.length > 0 && (
            <p className="rounded border border-blue-900/60 bg-blue-950/30 p-2 text-blue-100">
              {plan.tracked_items.join(', ')} {plan.tracked_items.length === 1 ? 'is' : 'are'} tracked inventory. Only the photo documentation changes; stock, reservations and the inventory link stay exactly as they are.
            </p>
          )}
          <p className="text-gray-500">No inventory, parts or purchasing records are changed.</p>
        </div>
      )}
    </OrganizeSheet>
  );
}
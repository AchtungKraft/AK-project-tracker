import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Loader2, ShieldAlert } from "lucide-react";
import StorageGate from "@/components/storageMobile/StorageGate";
import DeletedRow from "@/components/storageMobile/recovery/DeletedRow";
import { useIsAdmin } from "@/lib/clientAccounts";
import { listDeleted, restoreDeleted } from "@/lib/storageRecoveryApi";
import { toast } from "@/lib/notify";

/** Recently Deleted (administrators): restore soft-deleted photos, content and totes with their original identity. */
function DeletedList() {
  const qc = useQueryClient();
  const [busyId, setBusyId] = useState(null);
  const { data = [], isLoading, error } = useQuery({ queryKey: ['storageRecentlyDeleted'], queryFn: listDeleted, staleTime: 0 });
  const restore = async (row) => {
    if (!window.confirm(`Restore this ${row.type === 'container_delete' ? 'tote' : row.type === 'content_delete' ? 'item' : 'photo set'}? Inventory and reservations are not changed.`)) return;
    setBusyId(row.event_id);
    try {
      const r = await restoreDeleted(row.event_id);
      toast.success(r.location_changed ? 'Restored. Its old location was removed, so it is now in Unassigned.' : r.already_restored ? 'Already restored' : 'Restored');
      await Promise.all(['storageRecentlyDeleted', 'storageMobileContainer', 'storageMobileSearch', 'storageContainerCounts', 'storagePhotoGrid', 'storedPropertyContainer', 'storageContainers']
        .map((k) => qc.invalidateQueries({ queryKey: [k] })));
    } catch (e) { toast.error(e.message); }
    finally { setBusyId(null); }
  };
  if (isLoading) return <p className="flex items-center gap-2 text-sm text-gray-400"><Loader2 className="h-4 w-4 animate-spin" /> Loading…</p>;
  if (error) return <p className="text-sm text-red-300">{error.message}</p>;
  if (!data.length) return <p className="rounded-lg border border-gray-800 p-6 text-center text-sm text-gray-400">Nothing has been deleted recently.</p>;
  return <ul className="space-y-2">{data.map((r) => <DeletedRow key={r.event_id} row={r} busy={busyId === r.event_id} onRestore={restore} />)}</ul>;
}

export default function StorageRecentlyDeleted() {
  const isAdmin = useIsAdmin();
  return (
    <StorageGate>
      <div className="mx-auto w-full max-w-xl space-y-4 pb-4">
        <Link to="/storage" className="inline-flex items-center gap-1 text-sm text-gray-400"><ArrowLeft className="h-4 w-4" /> Storage</Link>
        <h1 className="text-2xl font-bold text-white">Recently Deleted</h1>
        <p className="text-xs text-gray-400">Restoring brings back the same records and QR identity. Inventory quantities and reservations are never restored automatically. Restore a tote before its photos or items.</p>
        {isAdmin ? <DeletedList /> : (
          <p className="flex items-center gap-2 rounded-lg border border-gray-800 p-4 text-sm text-gray-300"><ShieldAlert className="h-4 w-4 text-amber-400" /> Only administrators can view or restore deleted storage records.</p>
        )}
      </div>
    </StorageGate>
  );
}
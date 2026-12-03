import { useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, Info, Loader2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import OrganizeSheet from "@/components/inventory/photos/organize/OrganizeSheet";
import { newOpKey } from "@/lib/photoOrganizeApi";
import { deleteContainer, fetchDeletionPreview } from "@/lib/storageDeletionApi";
import DeleteToteSummary from "./DeleteToteSummary";

/** Delete Tote / Box (admins). Blocked while inventory, reservations or pending moves remain. */
export default function DeleteToteDialog({ tote, onClose, onDeleted }) {
  const [opKey] = useState(newOpKey);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState(null);
  const { data: p, isLoading, error, refetch } = useQuery({
    queryKey: ['storageDeletePreview', 'container', tote.id],
    queryFn: () => fetchDeletionPreview(tote.id, 'container'), retry: false, staleTime: 0,
  });
  const expected = (tote.short_code || tote.name || '').trim();
  const matches = code.trim().toUpperCase() === expected.toUpperCase();
  const inFlight = useRef(false);
  const submit = async () => {
    if (inFlight.current) return; // the server also enforces a single deletion per tote
    inFlight.current = true;
    setBusy(true); setFailure(null);
    try { await deleteContainer(tote.id, code, opKey); await onDeleted(); }
    catch (e) { setFailure(e.message); if (e.preview) refetch(); }
    finally { setBusy(false); inFlight.current = false; }
  };
  return (
    <OrganizeSheet title="Delete Tote / Box" description={`${tote.name} · ${tote.short_code || ''}`} busy={busy}
      confirmLabel="Delete Tote / Box" confirmDisabled={!p?.can_delete || !matches} onClose={onClose} onConfirm={submit}>
      {isLoading && <p className="flex items-center gap-2 text-sm text-gray-400"><Loader2 className="w-4 h-4 animate-spin" /> Checking contents…</p>}
      {error && <p className="text-xs text-red-300">{error.message}</p>}
      {p && <>
        <DeleteToteSummary p={p} />
        {p.blockers.map((b) => (
          <p key={b} className="flex gap-1.5 rounded border border-red-800/60 bg-red-950/30 p-2 text-xs text-red-200">
            <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" /><span>{b}</span>
          </p>
        ))}
        {p.warnings.map((w) => (
          <p key={w} className="flex gap-1.5 rounded border border-amber-800/60 bg-amber-950/30 p-2 text-xs text-amber-200">
            <Info className="w-3.5 h-3.5 mt-0.5 shrink-0" /><span>{w}</span>
          </p>
        ))}
        {p.can_delete && <>
          <p className="text-xs text-gray-300">
            The tote, its documented items and photos leave every active view. Records, files and history are kept.
            Its QR sticker will show "retired tote" and the number {tote.short_code} is never issued again.
            An administrator can restore it from Recently Deleted.
          </p>
          <label className="block space-y-1 text-xs text-gray-400">
            <span>Type <span className="font-mono text-red-300">{expected}</span> to confirm</span>
            <Input value={code} onChange={(e) => setCode(e.target.value)} autoCapitalize="characters" autoComplete="off"
              className="h-11 bg-gray-900 border-gray-700 font-mono text-white" />
          </label>
        </>}
      </>}
      {failure && <p className="text-xs text-red-300">{failure}</p>}
    </OrganizeSheet>
  );
}
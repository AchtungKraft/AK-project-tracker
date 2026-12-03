import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { storageMobile } from "@/lib/storageMobileApi";
import { buildLocationIndex } from "@/lib/locationIndex";
import { relocateInventoryRecord, newRelocateKey, invalidateAfterRelocate } from "@/lib/inventoryRelocateApi";
import { toast } from "@/lib/notify";
import LocationBrowser from "@/components/storageMobile/pickers/LocationBrowser";
import RelocateRecordConfirm from "./RelocateRecordConfirm";

const eligible = (l) => !l.system_key && !l.removal_state;

/** Full-screen "Relocate entire stock record": pick a location, review, move the whole record. */
export default function RelocateRecordDialog({ inventoryItemId, onClose, onDone }) {
  const qc = useQueryClient();
  const [dest, setDest] = useState(null); // { loc, path }
  const [picking, setPicking] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const keyRef = useRef(null); // one key per chosen destination; reused on retry
  const { data, isLoading, isError, error: loadError } = useQuery({
    queryKey: ['relocateRecord', inventoryItemId],
    queryFn: async () => {
      const item = await base44.entities.InventoryItem.get(inventoryItemId);
      const [part, locs] = await Promise.all([
        base44.entities.Part.get(item.part_id).catch(() => null),
        storageMobile('locations').then((d) => d.locations || []),
      ]);
      return { item, part, locations: locs };
    },
    staleTime: 0,
  });
  const index = data ? buildLocationIndex(data.locations) : null;

  const submit = async () => {
    setBusy(true); setError('');
    try {
      await relocateInventoryRecord({
        inventoryItemId, destinationLocationId: dest.loc.id, expectedLocationId: data.item.location_id,
        requestKey: keyRef.current, notes: 'Relocate entire stock record',
      });
      invalidateAfterRelocate(qc);
      toast.success(`All ${data.item.quantity_on_hand || 0} units moved to ${dest.path}`);
      onDone?.(dest.loc);
      onClose();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const body = () => {
    if (isLoading) return <div className="flex-1 flex items-center justify-center gap-2 text-gray-300"><Loader2 className="w-5 h-5 animate-spin" /> Loading…</div>;
    if (isError) return <div className="flex-1 flex flex-col items-center justify-center gap-3 p-6 text-amber-400">{loadError.message}<button onClick={onClose} className="text-sm text-gray-300 underline">Close</button></div>;
    if (picking) return (
      <LocationBrowser locations={data.locations} title="Relocate entire stock record" selectedId={dest?.loc.id} isSelectable={eligible}
        excludeIds={new Set(data.item.location_id ? [data.item.location_id] : [])} excludedMessage="The stock is already at this location."
        onBack={dest ? () => setPicking(false) : onClose}
        onPick={(loc, path) => { if (loc.id !== dest?.loc.id) keyRef.current = newRelocateKey(); setDest({ loc, path }); setError(''); setPicking(false); }} />
    );
    return (
      <RelocateRecordConfirm part={data.part} item={data.item} toPath={dest.path} busy={busy} error={error}
        fromPath={data.item.location_id ? index.pathText(data.item.location_id) : ''}
        onConfirm={submit} onChange={() => setPicking(true)} onCancel={onClose} />
    );
  };

  return (
    <div className="fixed inset-0 z-[88] flex flex-col bg-gray-950" style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}>
      {body()}
    </div>
  );
}
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { storageMobile } from "@/lib/storageMobileApi";
import { moveToteToLocation, invalidateAfterToteMove } from "@/lib/toteMoveApi";
import { toast } from "@/lib/notify";
import LocationBrowser from "./pickers/LocationBrowser";
import MoveToteConfirm from "./MoveToteConfirm";

/** Full-screen whole-tote move: search/browse/scan a location, confirm with full paths, existing move service. */
export default function MoveToteDialog({ tote, onClose, onMoved }) {
  const qc = useQueryClient();
  const [dest, setDest] = useState(null); // { loc, path }
  const [picking, setPicking] = useState(true);
  const { data: locations, isLoading, isError, error } = useQuery({
    queryKey: ['storageMobileLocations'],
    queryFn: () => storageMobile('locations').then((d) => d.locations || []),
    staleTime: 60_000,
  });
  const label = tote.short_code || tote.name;
  const move = useMutation({
    mutationFn: () => moveToteToLocation({
      containerId: tote.id, locationId: dest.loc.id, label,
      idempotencyKey: `ctr_move_${tote.id}_${dest.loc.id}_${Math.floor(Date.now() / 60000)}`,
    }),
    onSuccess: (result) => {
      invalidateAfterToteMove(qc, tote.id);
      toast.success(`Moved ${label} to ${dest.path}`);
      if (result?.custody_recorded === false) toast.warning('Tote moved, but the custody log needs administrator review.');
      onMoved?.(dest.loc, result);
      onClose();
    },
    onError: (e) => toast.error('Move failed: ' + e.message),
  });

  return (
    <div className="fixed inset-0 z-[80] flex flex-col bg-gray-950" style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}>
      {isLoading ? (
        <div className="flex-1 flex items-center justify-center gap-2 text-gray-300"><Loader2 className="w-5 h-5 animate-spin" /> Loading locations…</div>
      ) : isError ? (
        <div className="flex-1 flex flex-col items-center justify-center gap-3 p-6 text-center text-amber-400">
          {error.message}<button onClick={onClose} className="text-sm text-gray-300 underline">Close</button>
        </div>
      ) : picking ? (
        <LocationBrowser allowCreate locations={locations} title={`Move ${label}`} selectedId={dest?.loc.id}
          excludeIds={new Set(tote.location_id ? [tote.location_id] : [])} excludedMessage="The tote is already at this location."
          onBack={dest ? () => setPicking(false) : onClose}
          onPick={(loc, path) => { setDest({ loc, path }); setPicking(false); }} />
      ) : (
        <MoveToteConfirm tote={tote} fromPath={(tote.location_path || []).join(' / ')} toPath={dest.path}
          busy={move.isPending} onConfirm={() => move.mutate()} onChange={() => setPicking(true)} onCancel={onClose} />
      )}
    </div>
  );
}
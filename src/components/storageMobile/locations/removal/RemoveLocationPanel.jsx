import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Loader2, ShieldCheck, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import RemovalModeChoice from "./RemovalModeChoice";
import RemovalImpactSummary from "./RemovalImpactSummary";
import { locationRemoval, refreshAfterLocationRemoval } from "@/lib/locationRemovalApi";
import { toast } from "@/lib/notify";

/** Remove a location (desktop + mobile). The server calculates impact and does the work. */
export default function RemoveLocationPanel({ locationId, onClose, onRemoved }) {
  const qc = useQueryClient();
  const [mode, setMode] = useState('this_only');
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['locationRemovalPreview', locationId, mode],
    queryFn: () => locationRemoval('preview', { location_id: locationId, mode }).then((d) => d.preview),
    staleTime: 0,
  });
  const p = data;
  const blocked = !!p?.blockers?.length;
  const needsAgree = p && !p.empty;

  const remove = async () => {
    setBusy(true);
    try {
      const r = await locationRemoval('remove', { location_id: locationId, mode: p.mode, confirm: true });
      refreshAfterLocationRemoval(qc);
      const moved = r.moved ? r.moved.totes + r.moved.loose_inventory_records + r.moved.stored_property + r.moved.material_instances : 0;
      toast.success(`Removed ${p.location.name}${moved ? ` · ${moved} moved to Unassigned` : ''}`);
      onRemoved?.(r);
    } catch (e) {
      refreshAfterLocationRemoval(qc);
      toast.error(e.message);
    } finally { setBusy(false); }
  };

  return (
    <div className="fixed inset-0 z-[85] flex items-end sm:items-center justify-center bg-black/70 p-3" onClick={busy ? undefined : onClose}>
      <div className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-2xl border border-gray-800 bg-gray-900 p-5 space-y-4 text-white"
        onClick={(e) => e.stopPropagation()} style={{ marginBottom: 'env(safe-area-inset-bottom, 0px)' }}>
        <div>
          <h3 className="text-lg font-semibold">Remove {p?.location.name || 'location'}?</h3>
          {p?.location.path && <p className="text-xs text-gray-400 mt-0.5">{p.location.path}</p>}
        </div>
        {isLoading ? <div className="flex items-center gap-2 py-6 justify-center text-gray-400"><Loader2 className="w-4 h-4 animate-spin" /> Checking what is stored here…</div>
          : isError ? <p className="text-sm text-amber-400">{error.message}</p>
          : blocked ? (
            <div className="rounded-lg border border-amber-700/50 bg-amber-950/30 p-3 text-sm text-amber-200 space-y-1">
              {p.blockers.map((b) => <p key={b} className="flex gap-2"><AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />{b}</p>)}
            </div>
          ) : (
            <>
              {p.resuming && <p className="text-sm text-amber-300">A previous removal of this location did not finish. Removing again completes it safely without moving anything twice.</p>}
              {p.descendant_locations > 0 && !p.resuming && (
                <RemovalModeChoice mode={mode} onChange={(m) => { setMode(m); setAgreed(false); }} descendants={p.descendant_locations} keptMoveTo={p.kept_move_to} disabled={busy} />
              )}
              {p.empty ? <p className="text-sm text-gray-300">Nothing is stored here. The location will be hidden everywhere; its record and QR history are kept.</p>
                : <RemovalImpactSummary preview={p} />}
              <p className="flex gap-2 text-xs text-gray-400"><ShieldCheck className="w-4 h-4 shrink-0 text-emerald-400" />
                Nothing is deleted. Totes move whole with their contents, photos and owner. Stock keeps its quantities, costs and reservations.</p>
              {needsAgree && (
                <label className="flex items-start gap-3 rounded-lg border border-gray-700 p-3 text-sm cursor-pointer">
                  <Checkbox checked={agreed} onCheckedChange={(v) => setAgreed(v === true)} className="mt-0.5" />
                  <span>Move {p.counts.total_moving} record{p.counts.total_moving === 1 ? '' : 's'} to Unassigned and remove {p.locations_removed === 1 ? 'this location' : `${p.locations_removed} locations`}</span>
                </label>
              )}
            </>
          )}
        <div className="grid grid-cols-2 gap-2">
          <Button variant="outline" onClick={onClose} disabled={busy} className="h-11">{blocked ? 'Close' : 'Cancel'}</Button>
          <Button variant="destructive" onClick={remove} disabled={busy || !p || blocked || (needsAgree && !agreed)} className="h-11 gap-2">
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />} {busy ? 'Removing…' : 'Remove'}
          </Button>
        </div>
      </div>
    </div>
  );
}
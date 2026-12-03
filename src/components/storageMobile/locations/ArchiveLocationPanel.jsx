import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { storageLocations, LOCATION_QUERY_KEYS } from "@/lib/storageLocationsApi";
import { toast } from "@/lib/notify";

const DEP_LABELS = {
  child_locations: 'active sublocations', totes: 'totes stored here', home_for_totes: 'totes that call it home',
  inventory_items: 'Parts Tracker stock records', loose_contents: 'loose stored items',
};

/** Archive only when nothing depends on the location. Never deletes. */
export default function ArchiveLocationPanel({ location, dependencies, onClose, onArchived }) {
  const qc = useQueryClient();
  const [deps, setDeps] = useState(dependencies || {});
  const [busy, setBusy] = useState(false);
  const inUse = Object.entries(deps).filter(([, n]) => n > 0);

  const archive = async () => {
    setBusy(true);
    try {
      await storageLocations('archive', { location_id: location.id });
      LOCATION_QUERY_KEYS.forEach((queryKey) => qc.invalidateQueries({ queryKey }));
      toast.success(`Archived ${location.location_area}`);
      onArchived();
    } catch (e) {
      if (e.dependencies) setDeps(e.dependencies);
      toast.error(e.message);
    } finally { setBusy(false); }
  };

  return (
    <div className="fixed inset-0 z-[85] flex items-end sm:items-center justify-center bg-black/70 p-3" onClick={onClose}>
      <div className="w-full max-w-md rounded-2xl border border-gray-800 bg-gray-900 p-5 space-y-4 text-white" onClick={(e) => e.stopPropagation()}
        style={{ marginBottom: 'env(safe-area-inset-bottom, 0px)' }}>
        <h3 className="text-lg font-semibold">Archive {location.location_area}?</h3>
        {inUse.length ? (
          <div className="rounded-lg border border-amber-700/50 bg-amber-950/30 p-3 text-sm text-amber-200 space-y-1">
            <p className="flex gap-2 font-medium"><AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" /> This location is still in use:</p>
            <ul className="list-disc pl-6">{inUse.map(([k, n]) => <li key={k}>{n} {DEP_LABELS[k] || k}</li>)}</ul>
            <p className="text-xs text-amber-300/80">Move these first. Nothing is moved or deleted automatically.</p>
          </div>
        ) : (
          <p className="text-sm text-gray-300">It will be hidden from pickers. Its record, QR sticker and history are kept, and it can be restored.</p>
        )}
        <div className="grid grid-cols-2 gap-2">
          <Button variant="outline" onClick={onClose} disabled={busy} className="h-11">Cancel</Button>
          <Button onClick={archive} disabled={busy || inUse.length > 0} className="h-11">
            {busy && <Loader2 className="w-4 h-4 mr-2 animate-spin" />} Archive
          </Button>
        </div>
      </div>
    </div>
  );
}
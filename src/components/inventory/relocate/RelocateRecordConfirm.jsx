import { ArrowDown, Info, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";

const Stat = ({ label, value, tone = 'text-white' }) => (
  <div className="text-center">
    <p className="text-[11px] uppercase tracking-wider text-gray-500">{label}</p>
    <p className={`text-lg font-semibold ${tone}`}>{value}</p>
  </div>
);

/** Review screen for a whole-record relocation: part, quantities, both full paths. */
export default function RelocateRecordConfirm({ part, item, fromPath, toPath, busy, error, onConfirm, onChange, onCancel }) {
  const onHand = Number(item.quantity_on_hand) || 0;
  const reserved = Number(item.quantity_reserved) || 0;
  return (
    <div className="flex flex-col h-full min-h-0 text-white">
      <div className="flex-1 overflow-y-auto p-4 space-y-4 max-w-xl w-full mx-auto">
        <div>
          <p className="text-xs uppercase tracking-wider text-amber-400 font-semibold">Relocate entire stock record</p>
          <p className="text-lg font-bold mt-1 break-words">{part?.part_name || 'Unknown part'}</p>
          <p className="text-sm text-gray-400">{part?.vendor_part_number || part?.part_number || item.part_id}</p>
        </div>
        <div className="grid grid-cols-3 gap-2 rounded-xl border border-gray-800 bg-gray-900 p-3">
          <Stat label="On hand" value={onHand} />
          <Stat label="Reserved" value={reserved} tone={reserved ? 'text-orange-400' : 'text-gray-400'} />
          <Stat label="Available" value={onHand - reserved} tone="text-green-400" />
        </div>
        <div className="rounded-xl border border-gray-800 bg-gray-900 p-4 space-y-3">
          <div>
            <p className="text-[11px] uppercase tracking-wider text-gray-500">Current location</p>
            <p className="text-sm text-gray-300">{fromPath || 'No location set'}</p>
          </div>
          <ArrowDown className="w-4 h-4 text-gray-500" />
          <div>
            <p className="text-[11px] uppercase tracking-wider text-gray-500">Destination</p>
            <p className="text-sm font-semibold">{toPath}</p>
          </div>
        </div>
        <div className="flex gap-2 rounded-lg border border-amber-800/50 bg-amber-950/20 p-3 text-sm text-amber-100">
          <Info className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
          <p>All units will move to the selected physical location. Existing reservations and project allocations will remain unchanged.</p>
        </div>
        {error && <p className="text-sm text-red-400">{error}</p>}
      </div>
      <div className="border-t border-gray-800 p-3 grid grid-cols-3 gap-2" style={{ paddingBottom: 'calc(0.75rem + env(safe-area-inset-bottom, 0px))' }}>
        <Button variant="outline" className="h-12" onClick={onCancel} disabled={busy}>Cancel</Button>
        <Button variant="outline" className="h-12" onClick={onChange} disabled={busy}>Change</Button>
        <Button className="h-12 bg-amber-600 hover:bg-amber-700" onClick={onConfirm} disabled={busy}>
          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : error ? 'Retry' : `Move all ${onHand}`}
        </Button>
      </div>
    </div>
  );
}
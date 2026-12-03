import { ArrowDown, Loader2, MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Confirm a whole-tote move with both full location paths. */
export default function MoveToteConfirm({ tote, fromPath, toPath, busy, onConfirm, onChange, onCancel }) {
  return (
    <div className="flex flex-col h-full min-h-0 text-white">
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        <div>
          <p className="text-xs uppercase tracking-wider text-red-400 font-semibold">Move tote</p>
          <p className="text-xl font-bold font-mono mt-1">{tote.short_code || tote.name}</p>
          {tote.short_code && tote.name && tote.name !== tote.short_code && <p className="text-sm text-gray-300">{tote.name}</p>}
        </div>
        <div className="rounded-xl border border-gray-800 bg-gray-900 p-4 space-y-3">
          <div>
            <p className="text-[11px] uppercase tracking-wider text-gray-500">From</p>
            <p className="text-sm text-gray-300">{fromPath || 'No location'}</p>
          </div>
          <ArrowDown className="w-4 h-4 text-gray-500" />
          <div>
            <p className="text-[11px] uppercase tracking-wider text-gray-500">To</p>
            <p className="text-base font-semibold flex items-start gap-1.5"><MapPin className="w-4 h-4 mt-1 text-red-400 shrink-0" />{toPath}</p>
          </div>
        </div>
        <p className="text-xs text-gray-400">Owner, project, contents and the tote's QR code stay the same. Stock inventory is not changed.</p>
      </div>
      <div className="p-4 border-t border-gray-800 space-y-2" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 16px)' }}>
        <Button onClick={onConfirm} disabled={busy} className="w-full h-12 text-base">
          {busy && <Loader2 className="w-4 h-4 mr-2 animate-spin" />} Confirm Move
        </Button>
        <div className="grid grid-cols-2 gap-2">
          <Button variant="outline" onClick={onChange} disabled={busy} className="h-11">Change location</Button>
          <Button variant="outline" onClick={onCancel} disabled={busy} className="h-11">Cancel</Button>
        </div>
      </div>
    </div>
  );
}
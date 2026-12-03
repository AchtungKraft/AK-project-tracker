import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Loader2, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import QRScanner from "@/components/inventory/QRScanner";
import PutAwayConfirmCard from "./PutAwayConfirmCard";
import { storageMobile } from "@/lib/storageMobileApi";
import { moveToteToLocation, invalidateAfterToteMove } from "@/lib/toteMoveApi";
import { toast } from "@/lib/notify";

/**
 * Batch put-away: the destination stays fixed; scan tote after tote, confirm each one.
 * Unused labels are never activated here. Repeat scans in the session are ignored.
 */
export default function PutAwaySession({ location, path, onClose }) {
  const qc = useQueryClient();
  const session = useRef(Date.now().toString(36)).current;
  const [phase, setPhase] = useState('scan'); // scan | checking | confirm
  const [scanKey, setScanKey] = useState(0);
  const [tote, setTote] = useState(null);
  const [moved, setMoved] = useState([]);
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const rescan = () => { setTote(null); setPhase('scan'); setScanKey((k) => k + 1); };

  const onScan = async (text) => {
    setPhase('checking');
    try {
      const r = await storageMobile('resolve', { code: text });
      if (r.kind === 'reserved') throw new Error(`${r.label.short_code} is an unused label. Activate it with Scan Tote first.`);
      if (r.kind === 'location') throw new Error('That is a location sticker. Scan a tote sticker.');
      if (moved.some((m) => m.id === r.container_id)) throw new Error('Already put away in this session.');
      const { container } = await storageMobile('container', { container_id: r.container_id });
      if (container.location_id === location.id) throw new Error(`${container.short_code || container.name} is already here.`);
      setMsg(null); setTote(container); setPhase('confirm');
    } catch (e) { setMsg({ ok: false, text: e.message }); rescan(); }
  };

  const confirm = async () => {
    const label = tote.short_code || tote.name;
    setBusy(true);
    try {
      const res = await moveToteToLocation({ containerId: tote.id, locationId: location.id, label, idempotencyKey: `putaway_${session}_${tote.id}_${location.id}` });
      invalidateAfterToteMove(qc, tote.id);
      if (res?.custody_recorded === false) toast.warning('Tote moved, but the custody log needs administrator review.');
      setMoved((m) => [...m, { id: tote.id, label }]);
      setMsg({ ok: true, text: `${label} put away` });
      rescan();
    } catch (e) { setMsg({ ok: false, text: e.message }); }
    finally { setBusy(false); }
  };

  return (
    <div className="fixed inset-0 z-[80] flex flex-col bg-black text-white" style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}>
      <div className="flex items-center gap-3 px-4 py-3 border-b border-gray-800 bg-gray-950">
        <div className="flex-1 min-w-0">
          <p className="text-[11px] uppercase tracking-wider text-red-400 font-semibold">Put away to</p>
          <p className="text-sm font-semibold truncate">{path}</p>
        </div>
        <span className="rounded-full bg-green-700 px-3 py-1 text-sm font-bold" aria-label={`${moved.length} totes moved`}>{moved.length}</span>
        <Button onClick={onClose} variant="outline" className="h-10 px-3">Finish</Button>
      </div>
      {msg && (
        <p className={`flex items-center gap-2 px-4 py-2 text-sm ${msg.ok ? 'bg-green-950 text-green-300' : 'bg-amber-950 text-amber-300'}`}>
          {msg.ok ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertTriangle className="w-4 h-4 shrink-0" />}{msg.text}
        </p>
      )}
      {phase === 'scan' && <div className="flex-1 min-h-0"><QRScanner key={scanKey} className="h-full" onScan={onScan} onClose={onClose} /></div>}
      {phase === 'checking' && <div className="flex-1 flex items-center justify-center gap-2 text-gray-300"><Loader2 className="w-5 h-5 animate-spin" /> Checking tote…</div>}
      {phase === 'confirm' && tote && <PutAwayConfirmCard tote={tote} toPath={path} busy={busy} onConfirm={confirm} onSkip={rescan} />}
      {moved.length > 0 && (
        <p className="px-4 py-2 text-xs text-gray-400 border-t border-gray-800 bg-gray-950 truncate" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 8px)' }}>
          Moved: <span className="font-mono">{moved.map((m) => m.label).join(', ')}</span>
        </p>
      )}
    </div>
  );
}
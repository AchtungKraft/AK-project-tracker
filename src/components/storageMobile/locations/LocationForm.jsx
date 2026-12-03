import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2, MapPin, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import PickerField from "../pickers/PickerField";
import LocationBrowser from "../pickers/LocationBrowser";
import { buildLocationIndex } from "@/lib/locationIndex";
import { storageLocations, LOCATION_QUERY_KEYS } from "@/lib/storageLocationsApi";
import { toast } from "@/lib/notify";

/** Create a location/sublocation, or rename / re-parent / describe one. Identity and QR never change. */
export default function LocationForm({ mode, location, defaultParentId = null, locations, onClose, onSaved, dialog = false, embedded = false }) {
  const qc = useQueryClient();
  const index = useMemo(() => buildLocationIndex(locations), [locations]);
  const editing = mode === 'edit';
  const [name, setName] = useState(editing ? location.location_area || '' : '');
  const [description, setDescription] = useState(editing ? location.description || '' : '');
  const [parentId, setParentId] = useState(editing ? location.parent_id || null : defaultParentId);
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  // A location can't go inside itself or its own sublocations.
  const exclude = useMemo(() => {
    const s = new Set();
    const walk = (id) => { if (s.has(id)) return; s.add(id); index.childrenOf(id).forEach((c) => walk(c.id)); };
    if (editing) walk(location.id);
    return s;
  }, [editing, location, index]);

  const save = async () => {
    setBusy(true); setErr('');
    try {
      const params = { location_area: name, parent_id: parentId, description };
      const r = await storageLocations(editing ? 'update' : 'create', editing ? { location_id: location.id, ...params } : params);
      LOCATION_QUERY_KEYS.forEach((queryKey) => qc.invalidateQueries({ queryKey }));
      toast.success(editing ? 'Location saved' : `Created ${r.location.location_area}`);
      onSaved?.(r.location);
      onClose();
    } catch (e) { setErr(e.message); }
    finally { setBusy(false); }
  };

  // Desktop: the same form as a centered dialog instead of a full-screen panel.
  const parentChanged = editing && parentId !== (location.parent_id || null);
  const panel = (
    <div className={embedded ? "flex flex-col h-full min-h-[60vh] bg-gray-950 text-white" : dialog ? "w-full max-w-lg h-[min(640px,90vh)] flex flex-col bg-gray-950 text-white rounded-xl border border-gray-800 overflow-hidden shadow-2xl"
      : "fixed inset-0 z-[85] flex flex-col bg-gray-950 text-white"} style={dialog ? undefined : { paddingTop: 'env(safe-area-inset-top, 0px)' }}>
      {picking ? (
        <LocationBrowser locations={locations} excludeIds={exclude} selectedId={parentId} title="Parent location"
          onBack={() => setPicking(false)} onPick={(l) => { setParentId(l.id); setPicking(false); }} />
      ) : <>
        <div className="flex items-center gap-1 px-2 h-14 border-b border-gray-800 shrink-0">
          <button type="button" onClick={onClose} aria-label="Close" className="h-11 w-11 flex items-center justify-center rounded-lg text-gray-300 active:bg-gray-800"><X className="w-5 h-5" /></button>
          <h3 className="text-base font-semibold">{editing ? 'Edit location' : parentId ? 'New sublocation' : 'New location'}</h3>
        </div>
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          <label className="block text-sm text-gray-300">Name *
            <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder="Bench Drawers" className="mt-1 h-12" disabled={busy} />
          </label>
          <PickerField label="Inside" icon={MapPin} disabled={busy} placeholder="Top level (no parent)"
            value={parentId ? index.pathText(parentId) : null} onOpen={() => setPicking(true)} />
          {parentId && <button type="button" onClick={() => setParentId(null)} disabled={busy} className="text-xs text-gray-400 underline">Make it a top-level location</button>}
          <label className="block text-sm text-gray-300">Description
            <Textarea value={description} onChange={(e) => setDescription(e.target.value)} maxLength={500} rows={3} className="mt-1" disabled={busy} />
          </label>
          {parentChanged && (
            <div className="rounded-lg border border-amber-700/60 bg-amber-950/30 p-3 text-xs text-amber-100 space-y-1">
              <p className="font-semibold">Moving in the hierarchy</p>
              <p>From: {index.pathText(location.id)}</p>
              <p>To: {[parentId ? index.pathText(parentId) : null, name.trim() || location.location_area].filter(Boolean).join(' / ')}</p>
              {exclude.size > 1 && <p>{exclude.size - 1} sublocation{exclude.size === 2 ? '' : 's'} move with it.</p>}
              <p>Totes, stock and contents stay assigned to this location. Nothing else is moved and ownership doesn't change.</p>
            </div>
          )}
          {editing && <p className="text-xs text-gray-400">Renaming or moving keeps the same QR sticker, and everything stored here stays here.</p>}
          {err && <p className="text-sm text-red-400">{err}</p>}
        </div>
        <div className="p-4 border-t border-gray-800" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 16px)' }}>
          <Button onClick={save} disabled={busy || !name.trim()} className="w-full h-12 text-base">
            {busy && <Loader2 className="w-4 h-4 mr-2 animate-spin" />} {editing ? (parentChanged ? 'Confirm move & save' : 'Save') : 'Create location'}
          </Button>
        </div>
      </>}
    </div>
  );
  if (!dialog || embedded) return panel;
  return (
    <div className="fixed inset-0 z-[85] flex items-center justify-center bg-black/70 p-4" onClick={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}>
      {panel}
    </div>
  );
}
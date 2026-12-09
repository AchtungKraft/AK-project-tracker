import { useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeft, Loader2, Plus, Printer, Search, Trash2, X } from "lucide-react";
import RemoveLocationPanel from "@/components/storageMobile/locations/removal/RemoveLocationPanel";
import UnassignedShortcut from "@/components/storageMobile/locations/UnassignedShortcut";
import { Button } from "@/components/ui/button";
import SearchResults from "@/components/storageMobile/SearchResults";
import { useDebounced } from "@/components/storageMobile/useDebounced";
import StorageGate from "@/components/storageMobile/StorageGate";
import LocationSearchList from "@/components/storageMobile/locations/LocationSearchList";
import LocationForm from "@/components/storageMobile/locations/LocationForm";
import useLocationTree from "@/components/storageMobile/locations/useLocationTree";
import useOpenLocationPrint from "@/components/storageMobile/locations/useOpenLocationPrint";
import { buildLocationIndex } from "@/lib/locationIndex";
import { locationUrl } from "@/lib/storageLocationsApi";

/** Storage Mobile → Locations: search/browse the hierarchy, open a location, create, select stickers to print. */
export default function StorageLocations() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [selecting, setSelecting] = useState(params.get('select') === '1');
  const [checked, setChecked] = useState(() => new Set());
  const [creating, setCreating] = useState(false);
  const [q, setQ] = useState(params.get('q') || '');
  const [propertySearch,setPropertySearch]=useState(!!params.get('q'));
  const debounced=useDebounced(q.trim(),300);
  const { data: locations = [], isLoading, isError, error } = useLocationTree();
  const index = useMemo(() => buildLocationIndex(locations), [locations]);
  const openPrint = useOpenLocationPrint('/storage/locations?select=1');

  const toggle = (l) => setChecked((prev) => { const n = new Set(prev); n.has(l.id) ? n.delete(l.id) : n.add(l.id); return n; });
  const [removeMode, setRemoveMode] = useState(false);
  const [removingId, setRemovingId] = useState(null);
  const onPick = (l) => (selecting ? toggle(l) : removeMode ? setRemovingId(l.id) : navigate(locationUrl(l.id)));
  const stopSelecting = () => { setSelecting(false); setChecked(new Set()); };

  return (
    <StorageGate>
      <div className="mx-auto w-full max-w-[1400px] space-y-3 px-4 py-4 sm:px-6 lg:px-7 pb-24">
        <div className="flex items-center gap-2">
          <Link to="/storage" aria-label="Back to Storage" className="h-11 w-11 -ml-2 flex items-center justify-center text-gray-300"><ArrowLeft className="w-5 h-5" /></Link>
          <h1 className="flex-1 text-2xl font-bold text-white">Manage Locations</h1>
          {!selecting && <Button onClick={() => setCreating(true)} className="h-11 gap-1"><Plus className="w-4 h-4" /> New Location</Button>}
        </div>
        <nav className="flex flex-wrap gap-2 text-sm">{[["/storage","Overview"],["/storage?view=totes","Totes / Boxes"],["/storage?view=contents","Contents"]].map(([url,label])=><Link key={url} to={url+(propertySearch&&q?(url.includes("?")?"&":"?")+"q="+encodeURIComponent(q):"")} className="rounded-lg border border-gray-700 px-4 py-2">{label}</Link>)}<span className="rounded-lg bg-red-600 px-4 py-2 text-white">Locations</span></nav>
        <p className="text-sm text-gray-400">Browse physical locations or find where stored property is located.</p>
        {!selecting && !removeMode && <div className="flex gap-2"><button className={"rounded border px-3 py-2 "+(!propertySearch?"bg-red-600":"border-gray-700")} onClick={()=>{setPropertySearch(false);setQ("");}}>Location names</button><button className={"rounded border px-3 py-2 "+(propertySearch?"bg-red-600":"border-gray-700")} onClick={()=>setPropertySearch(true)}>Find stored property</button></div>}
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-500 pointer-events-none" />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={propertySearch&&!selecting&&!removeMode?"Item, part, tote or photo text":"Search name or path"} autoComplete="off"
            className="w-full h-12 rounded-xl bg-gray-900 border border-gray-700 pl-10 pr-11 text-base text-white placeholder:text-gray-500 focus:outline-none focus:border-red-500" />
          {q && <button type="button" onClick={() => setQ('')} aria-label="Clear search" className="absolute right-1 top-1/2 -translate-y-1/2 h-10 w-10 flex items-center justify-center text-gray-400"><X className="w-4 h-4" /></button>}
        </div>
        {selecting ? (
          <div className="flex items-center justify-between rounded-xl border border-gray-800 bg-gray-900 px-3 py-2 text-sm text-gray-300">
            <span>Tap locations to print stickers · {checked.size} selected</span>
            <button type="button" onClick={stopSelecting} className="text-gray-400 underline">Cancel</button>
          </div>
        ) : removeMode ? (
          <div className="flex items-center justify-between rounded-xl border border-red-900/50 bg-red-950/20 px-3 py-2 text-sm text-red-200">
            <span>Tap the location to remove</span>
            <button type="button" onClick={() => setRemoveMode(false)} className="text-gray-400 underline">Done</button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-x-5">
            <button type="button" onClick={() => {setQ("");setPropertySearch(false);setSelecting(true);}} className="flex items-center gap-2 text-sm text-gray-300 py-1"><Printer className="w-4 h-4" /> Select stickers to print</button>
            <button type="button" onClick={() => {setQ("");setPropertySearch(false);setRemoveMode(true);}} className="flex items-center gap-2 text-sm text-gray-300 py-1"><Trash2 className="w-4 h-4" /> Remove a location</button>
          </div>
        )}
        {!selecting && !removeMode && <UnassignedShortcut locations={locations} />}
        {propertySearch && !selecting && !removeMode ? <SearchResults q={debounced} groupLocations/> : <div className="rounded-xl border border-gray-800 bg-gray-950 overflow-hidden">
          {isLoading ? <div className="flex items-center justify-center gap-2 py-10 text-gray-400"><Loader2 className="w-4 h-4 animate-spin" /> Loading locations…</div>
            : isError ? <p className="p-6 text-center text-amber-400">{error.message}</p>
            : <LocationSearchList locations={locations} index={index} query={q} isChecked={(l) => checked.has(l.id)} onPick={onPick} />}
        </div>}
      </div>
      {selecting && checked.size > 0 && (
        <div className="fixed left-0 right-0 bottom-[calc(56px+env(safe-area-inset-bottom,0px))] md:bottom-0 z-[55] p-3 bg-gray-950 border-t border-gray-800">
          <Button onClick={() => openPrint(locations.filter((l) => checked.has(l.id)), locations)} className="w-full max-w-xl mx-auto flex h-12 gap-2 text-base">
            <Printer className="w-5 h-5" /> Print {checked.size} location sticker{checked.size === 1 ? '' : 's'}
          </Button>
        </div>
      )}
      {removingId && <RemoveLocationPanel locationId={removingId} onClose={() => setRemovingId(null)} onRemoved={() => setRemovingId(null)} />}
      {creating && <LocationForm mode="create" locations={locations} onClose={() => setCreating(false)} onSaved={(l) => navigate(`${locationUrl(l.id)}&created=1`)} />}
    </StorageGate>
  );
}
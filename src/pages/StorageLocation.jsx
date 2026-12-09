import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ChevronRight, Loader2, MapPin } from "lucide-react";
import StorageBrowse from "@/components/storageMobile/StorageBrowse";
import StorageGate from "@/components/storageMobile/StorageGate";
import LocationDetailActions from "@/components/storageMobile/locations/LocationDetailActions";
import LocationTotesList from "@/components/storageMobile/locations/LocationTotesList";
import LocationForm from "@/components/storageMobile/locations/LocationForm";
import RemoveLocationPanel from "@/components/storageMobile/locations/removal/RemoveLocationPanel";
import RemovedLocationNotice from "@/components/storageMobile/locations/removal/RemovedLocationNotice";
import PutAwaySession from "@/components/storageMobile/locations/PutAwaySession";
import LocationCreatedCard from "@/components/storageMobile/locations/LocationCreatedCard";
import useLocationTree from "@/components/storageMobile/locations/useLocationTree";
import useOpenLocationPrint from "@/components/storageMobile/locations/useOpenLocationPrint";
import { storageLocations, locationUrl, locationLabelId } from "@/lib/storageLocationsApi";

function NotFoundMeta() {
  useEffect(() => {
    const m = document.createElement('meta'); m.name = 'prerender-status-code'; m.content = '404';
    document.head.appendChild(m);
    return () => m.remove();
  }, []);
  return null;
}

function Detail({ id, created }) {
  const navigate = useNavigate();
  const onDone = () => navigate(locationUrl(id), { replace: true });
  const [open, setOpen] = useState(null);
  const [visual, setVisual] = useState(false); // edit | child | archive | putaway
  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['storageLocationDetail', id],
    queryFn: () => storageLocations('detail', { location_id: id }),
  });
  const { data: all = [] } = useLocationTree();
  const openPrint = useOpenLocationPrint(locationUrl(id));

  if (isLoading) return <div className="flex items-center justify-center gap-2 py-16 text-gray-400"><Loader2 className="w-5 h-5 animate-spin" /> Opening location…</div>;
  if (isError) {
    return (
      <div className="py-16 text-center space-y-3">
        {/not found/i.test(error.message) && <NotFoundMeta />}
        <p className="text-white">{error.message}</p>
        <Link to="/storage/locations" className="text-sm text-gray-300 underline">All locations</Link>
      </div>
    );
  }
  const { location: loc, path, children, totes } = data;
  const fullPath = path.map((p) => p.name).join(' / ');
  const close = () => setOpen(null);
  if (loc.removal_state) return <RemovedLocationNotice location={loc} path={fullPath} />;
  const system = !!loc.system_key;

  return (
    <div className="space-y-4">
      <Link to="/storage" className="text-sm text-gray-400 mr-4 hover:underline">Storage</Link>
      <Link to="/storage/locations" className="inline-flex items-center gap-1 text-sm text-gray-300 py-2"><ArrowLeft className="w-4 h-4" /> Locations</Link>
      <div>
        {path.length > 1 && (
          <p className="text-xs text-gray-400 flex flex-wrap items-center gap-1">
            {path.slice(0, -1).map((p) => <span key={p.id} className="flex items-center gap-1"><Link to={locationUrl(p.id)} className="underline-offset-2 hover:underline">{p.name}</Link><ChevronRight className="w-3 h-3" /></span>)}
          </p>
        )}
        <h1 className="text-2xl font-bold text-white flex items-start gap-2"><MapPin className="w-6 h-6 mt-1 text-red-500 shrink-0" />{loc.location_area}</h1>
        <p className="text-xs text-gray-500 font-mono mt-1">{locationLabelId(loc)}{!loc.active && ' · Archived'}</p>
        {loc.description && <p className="text-sm text-gray-300 mt-2">{loc.description}</p>}
      </div>
      {created && loc.active && <LocationCreatedCard name={loc.location_area} onPrint={() => openPrint([loc], all.length ? all : [loc])}
        onAddChild={() => setOpen('child')} onPutAway={() => setOpen('putaway')} onDone={onDone} />}
      {system && <p className="text-sm text-amber-200 rounded-xl border border-amber-800/40 bg-amber-950/20 p-3">System location. Totes and stock land here when their location is removed. Open a tote and use Move Tote to put it away.</p>}
      {loc.active && <LocationDetailActions system={system} onPutAway={() => setOpen('putaway')} onPrint={() => openPrint([loc], all.length ? all : [loc])}
        onEdit={() => setOpen('edit')} onAddChild={() => setOpen('child')} onRemove={() => setOpen('remove')} />}
      {children.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-sm font-semibold text-gray-300">Sublocations ({children.length})</h2>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {children.map((c) => (
              <Link key={c.id} to={locationUrl(c.id)} className="flex items-center gap-3 px-4 min-h-[52px] rounded-xl border border-gray-800 bg-gray-900 hover:border-gray-600 active:bg-gray-800">
                <MapPin className="w-4 h-4 text-gray-400" /><span className="flex-1 text-sm text-white truncate">{c.location_area}</span><ChevronRight className="w-4 h-4 text-gray-500" />
              </Link>
            ))}
          </div>
        </section>
      )}
      <section className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-sm font-semibold text-gray-300">Totes directly here ({totes.length})</h2><button className="rounded border border-gray-700 px-3 py-2 text-sm" onClick={()=>setVisual(v=>!v)}>{visual?"Original list":"Browse photos & search"}</button></div>
        {visual ? <StorageBrowse fixedLocationId={id}/> : <LocationTotesList totes={totes} />}
      </section>
      {(open === 'edit' || open === 'child') && (
        <LocationForm mode={open === 'edit' ? 'edit' : 'create'} location={loc} defaultParentId={open === 'child' ? loc.id : null}
          locations={all} onClose={close} onSaved={(saved) => { if (open === 'child') navigate(`${locationUrl(saved.id)}&created=1`); }} />
      )}
      {open === 'remove' && <RemoveLocationPanel locationId={loc.id} onClose={close} onRemoved={() => navigate('/storage/locations')} />}
      {open === 'putaway' && <PutAwaySession location={loc} path={fullPath} onClose={close} />}
    </div>
  );
}

/** Location detail (also the target of location QR stickers via /sl/{id}). Staff only. */
export default function StorageLocation() {
  const [params] = useSearchParams();
  const id = params.get('id') || '';
  return <StorageGate><div className="mx-auto w-full max-w-[1400px] px-4 py-4 sm:px-6 lg:px-8"><Detail key={id} id={id} created={params.get('created') === '1'} /></div></StorageGate>;
}
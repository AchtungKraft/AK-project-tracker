import { useState, useRef } from "react";
import ContentsBrowse from "@/components/storageMobile/ContentsBrowse";
import StorageBrowse from "@/components/storageMobile/StorageBrowse";
import { Search, Package, Layers, MapPin } from "lucide-react";
import UnifiedStorageSearch from "@/components/storageMobile/UnifiedStorageSearch";
import { useDebounced } from "@/components/storageMobile/useDebounced";
import { Link, useSearchParams } from "react-router-dom";
import StorageGate from "@/components/storageMobile/StorageGate";
import StorageHomeActions from "@/components/storageMobile/StorageHomeActions";
import RecentTotes from "@/components/storageMobile/RecentTotes";
import UnassignedShortcut from "@/components/storageMobile/locations/UnassignedShortcut";
import useLocationTree from "@/components/storageMobile/locations/useLocationTree";
import ToteScanner from "@/components/storageMobile/ToteScanner";
import PrintStickersDialog from "@/components/storageMobile/print/PrintStickersDialog";
import { useIsAdmin } from "@/lib/clientAccounts";

/** Storage Mobile home: scan, find, capture, move. Loads only the user's recent totes. */
const navClass = active => "rounded-lg border px-4 py-2 text-sm font-medium " + (active ? "bg-red-600 border-red-600 text-white" : "border-gray-700 text-gray-300 hover:bg-gray-800");
export default function StorageMobile() {
  const searchRef = useRef(null);

  const [scan, setScan] = useState(null); // null = closed, { act }
  const [params, setParams] = useSearchParams();
  const search = params.get('q') || '';
  const setSearch = value => setParams(prev => { const next = new URLSearchParams(prev); if(value) next.set('q',value); else next.delete('q'); return next; }, {replace:true});
  const tabUrl = view => {const next=new URLSearchParams(params);next.delete("print");if(view)next.set("view",view);else next.delete("view");return "/storage?"+next.toString();};
  const q = useDebounced(search.trim(), 300);
  const { data: locations = [] } = useLocationTree();
  const isAdmin = useIsAdmin();
  // ?print=new|reprint reopens the sticker dialog when returning from the print page.
  const [printing, setPrinting] = useState(() => params.get('print'));
  const closePrint = () => {
    setPrinting(null);
    if (params.get('print')) { const next = new URLSearchParams(params); next.delete('print'); setParams(next, { replace: true }); }
  };
  return (
    <StorageGate>
      <div className="mx-auto w-full max-w-[1600px] min-w-0 space-y-5 px-4 py-4 sm:px-6 lg:px-7 lg:py-6">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div><h1 className="text-2xl lg:text-3xl font-bold text-white">STORAGE</h1><p className="text-sm text-gray-400 mt-1">Find, document and manage physical property across the shop.</p></div>
          <div className="flex items-center gap-3">
            {isAdmin && <Link to="/storage/deleted" className="text-xs text-gray-400 underline-offset-2 hover:underline">Recently Deleted</Link>}
            <Link to="/partstracker?tab=locations" className="text-xs text-gray-400 underline-offset-2 hover:underline">Full Locations</Link>
          </div>
        </div>
        <nav className="flex flex-wrap gap-2">
          <Link className={navClass(!params.get("view"))} to={tabUrl("")}>Overview</Link>
          <Link className={navClass(params.get("view")==="totes")} to={tabUrl("totes")}>Totes / Boxes</Link>
          <Link className={navClass(params.get("view")==="contents")} to={tabUrl("contents")}>Contents</Link>
          <Link className="rounded border border-gray-700 px-4 py-2" to={"/storage/locations"+(search?"?q="+encodeURIComponent(search):"")}>Locations</Link>
        </nav>
        {params.get('view') === 'totes' ? <StorageBrowse locations={locations} /> : params.get('view') === 'contents' ? <ContentsBrowse locations={locations} projectId={params.get('project_id')||''} clientId={params.get('client_account_id')||''}/> : <>
        <section className="space-y-3">
          <label htmlFor="storage-home-search" className="text-sm font-semibold text-gray-300">Find totes, boxes, contents and locations</label>
          <div className="relative">
            <Search className="absolute left-3 top-4 w-5 h-5 text-gray-500 pointer-events-none" />
            <input ref={searchRef} id="storage-home-search" type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Name, part, project, location or photo text" className="w-full h-12 rounded-xl bg-gray-900 border border-gray-700 pl-11 pr-3 text-base text-white" />
          </div>
          <select aria-label="Physical location" value={params.get("location_id")||""} onChange={e=>setParams(prev=>{const next=new URLSearchParams(prev);if(e.target.value)next.set("location_id",e.target.value);else next.delete("location_id");return next;},{replace:true})} className="max-w-full rounded border border-gray-700 bg-gray-900 p-3 text-white"><option value="">All locations</option>{locations.filter(l=>l.active!==false&&!l.removal_state).map(l=><option key={l.id} value={l.id}>{l.location_area}</option>)}</select>
          {search.trim().length > 0 && <UnifiedStorageSearch q={q} locationId={params.get("location_id")||""} />}
        </section>
        {!search.trim() && <>
        <div className="grid gap-3 sm:grid-cols-3">
          {[{url:"/storage?view=totes",title:"Totes / Boxes",desc:"Browse containers and photos",Icon:Package},{url:"/storage?view=contents",title:"Contents",desc:"Find individual documented items",Icon:Layers},{url:"/storage/locations",title:"Locations",desc:"Explore shelves and storage areas",Icon:MapPin}].map(({url,title,desc,Icon})=><Link key={url} to={url} className="rounded-xl border border-gray-700 bg-gray-900/70 p-4 hover:border-red-500 flex items-center gap-3"><Icon className="w-6 h-6 shrink-0 text-red-300"/><div><div className="font-semibold text-white">{title}</div><div className="text-xs text-gray-400">{desc}</div></div></Link>)}
        </div>
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <section className="space-y-3 min-w-0">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-gray-400">Shop actions</h2>
            <StorageHomeActions onFind={() => { searchRef.current?.focus(); searchRef.current?.scrollIntoView({block:"nearest"}); }} onScan={(act) => setScan({ act })} onPrint={() => setPrinting('new')} />
            <UnassignedShortcut locations={locations} />
          </section>
          <section className="min-w-0"><RecentTotes compact limit={4} /></section>
        </div>
        </>}
        </>}
      </div>
      {scan && <ToteScanner act={scan.act} onClose={() => setScan(null)} />}
      {printing && <PrintStickersDialog initialMode={printing === 'reprint' ? 'reprint' : 'new'} restore={!!params.get('print')} onClose={closePrint} />}
    </StorageGate>
  );
}
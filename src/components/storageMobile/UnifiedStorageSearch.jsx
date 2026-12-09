import { useInfiniteQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Package, MapPin } from "lucide-react";
import { storageMobile, toteUrl } from "@/lib/storageMobileApi";
import { locationUrl } from "@/lib/storageLocationsApi";
import useLocationTree from "./locations/useLocationTree";
import ToteRow from "./ToteRow";
import PhotoTextMatch from "./PhotoTextMatch";

export default function UnifiedStorageSearch({q, locationId=""}) {
  const tree=useLocationTree();
  const totes=useInfiniteQuery({queryKey:["storageMobileSearch",q,locationId],queryFn:({pageParam})=>storageMobile("search",{q,location_id:locationId,page:pageParam}),initialPageParam:0,getNextPageParam:p=>p.has_more?p.page+1:undefined,enabled:q.length>=2});
  const items=useInfiniteQuery({queryKey:["storageUnifiedItems",q,locationId],queryFn:({pageParam})=>storageMobile("browse_contents",{q,location_id:locationId,page:pageParam}),initialPageParam:0,getNextPageParam:p=>p.has_more?p.page+1:undefined,enabled:q.length>=2});
  const rows=query=>[...new Map((query.data?.pages.flatMap(p=>p.results)||[]).map(r=>[r.id,r])).values()];
  const ts=rows(totes),is=rows(items);
  const matched=new Set([...ts,...is].map(r=>r.location_id).filter(Boolean));
  const locs=(tree.data||[]).filter(l=>l.active!==false&&!l.removal_state&&(!locationId||l.id===locationId)&&(matched.has(l.id)||[l.location_area,l.short_code].some(v=>String(v||"").toLowerCase().includes(q.toLowerCase()))));
  const status=(query,rs,label)=><>{query.isLoading?<p className="text-gray-400">Searching…</p>:query.isError?<p role="alert">{query.error.message} <button onClick={()=>query.refetch()}>Retry</button></p>:!rs.length?<p className="text-gray-400">No matching {label}.</p>:null}</>;
  const more=query=>query.hasNextPage&&<button className="w-full rounded border border-gray-700 p-3" disabled={query.isFetchingNextPage} onClick={()=>query.fetchNextPage()}>Load more</button>;
  if(q.length<2)return <p className="text-sm text-gray-400">Enter at least two characters.</p>;
  return <div className="space-y-6">
    <section className="space-y-2"><h2 className="font-semibold text-white">Totes / Boxes · {totes.data?.pages[0]?.total??ts.length}</h2>{status(totes,ts,"totes")}{ts.map(t=><div key={t.id}><ToteRow tote={t}/>{t.photo_match&&<PhotoTextMatch tote={t} match={t.photo_match}/>}</div>)}{more(totes)}</section>
    <section className="space-y-2"><h2 className="font-semibold text-white">Contents · {is.length} loaded</h2><p className="text-xs text-gray-400">Documented property, not available inventory.</p>{status(items,is,"items")}<div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">{is.map(i=><Link key={i.id} to={i.tote?toteUrl(i.tote.id)+"&item="+encodeURIComponent(i.id):i.location_id?locationUrl(i.location_id):"/storage?view=contents&q="+encodeURIComponent(q)} state={i.tote?{fromContents:true}:undefined} className="flex gap-3 items-center min-w-0 rounded-xl border border-gray-700 bg-gray-900 p-3">{i.thumb?<img src={i.thumb} alt="" loading="lazy" className="w-20 h-20 rounded object-cover shrink-0"/>:<Package className="w-12 h-12 shrink-0 text-gray-500"/>}<div className="min-w-0"><h3 className="font-semibold break-words">{i.name}</h3><p className="text-xs text-gray-400 break-words">{i.tote?.name||"No tote assigned"} · {i.tote?.location_path?.join(" › ")||i.location_name||"No location"}</p><p className="text-xs text-blue-300">{[i.client_name,i.project_name].filter(Boolean).join(" · ")||i.tote?.client_name}</p></div></Link>)}</div>{more(items)}</section>
    <section className="space-y-2"><h2 className="font-semibold text-white">Locations</h2><p className="text-xs text-gray-400">Matching location names and locations of loaded results.</p>{status(tree,locs,"locations")}{locs.map(l=><Link key={l.id} to={locationUrl(l.id)} className="flex gap-3 items-center rounded-xl border border-gray-700 bg-gray-900 p-3"><MapPin className="w-5 h-5 text-red-300"/><span>{l.location_area}</span></Link>)}</section>
  </div>;
}

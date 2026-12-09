import { useState } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { Package } from "lucide-react";
import { storageMobile, toteUrl } from "@/lib/storageMobileApi";
import { useDebounced } from "./useDebounced";
export default function ContentsBrowse({projectId="",clientId="",locations=[]}) {
  const [params,setParams]=useSearchParams();
  const search=params.get("q")||"";
  const owner=params.get("owner")||"";
  const location=params.get("location_id")||"";
  const update=(key,value)=>setParams(prev=>{const next=new URLSearchParams(prev);if(value)next.set(key,value);else next.delete(key);return next;},{replace:true});
  const setSearch=value=>update("q",value);
  const setOwner=value=>update("owner",value);
  const [list,setList]=useState(false);
  const q=useDebounced(search.trim(),300);
  const query=useInfiniteQuery({queryKey:["storageContentsBrowse",q,owner,projectId,clientId,location],queryFn:({pageParam})=>storageMobile("browse_contents",{q,ownership_type:owner,location_id:location,project_id:projectId,client_account_id:clientId,page:pageParam}),initialPageParam:0,getNextPageParam:p=>p.has_more?p.page+1:undefined,staleTime:0});
  const rows=[...new Map((query.data?.pages.flatMap(p=>p.results)||[]).map(r=>[r.id,r])).values()];
  return <section className="space-y-3">
    <div className="flex flex-wrap gap-2"><input aria-label="Search contents" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Item, description, part number or photo text" className="min-w-0 flex-1 rounded border border-gray-700 bg-gray-900 p-3 text-white"/><select aria-label="Ownership" value={owner} onChange={e=>setOwner(e.target.value)} className="rounded border border-gray-700 bg-gray-900 p-3 text-white"><option value="">All ownership</option><option value="client">Client-owned</option><option value="ak">AK-owned</option><option value="third_party">Third party</option><option value="unknown">Unknown</option></select><select aria-label="Physical location" value={location} onChange={e=>update("location_id",e.target.value)} className="max-w-full rounded border border-gray-700 bg-gray-900 p-3 text-white"><option value="">All locations</option>{locations.filter(l=>l.active!==false&&!l.removal_state).map(l=><option key={l.id} value={l.id}>{l.location_area}</option>)}</select></div>
    {(projectId||clientId)&&<div className="flex items-center gap-2 text-sm text-blue-300"><span>{projectId?"Filtered to selected project":"Filtered to selected client owner"}</span><Link className="underline" to="/storage?view=contents">Clear filter</Link></div>}
    <div className="flex items-center justify-between gap-2"><span className="text-sm text-gray-300">{rows.length} items loaded{query.hasNextPage?" · more available":""}</span><button className="rounded border border-gray-700 px-3 py-2 text-sm" onClick={()=>setList(v=>!v)}>{list?"Photo grid":"List view"}</button></div><p className="text-xs text-gray-400">Documented property, not available inventory. For unsorted photo matches use Overview search.</p>
    {query.isLoading&&<p>Loading contents…</p>}{query.isError&&<p role="alert">{query.error.message} <button onClick={()=>query.refetch()}>Retry</button></p>}
    {query.isSuccess&&!rows.length&&<p>No matching items on loaded pages.</p>}
    <div className={list?"grid gap-2":"grid gap-3 grid-cols-2 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5"}>{rows.map(i=><article key={i.id} className={"min-w-0 rounded-xl border border-gray-700 bg-gray-900 p-2 "+(list?"flex gap-3 items-start":"space-y-2")}>
      <Link to={i.tote?toteUrl(i.tote.id)+"&item="+encodeURIComponent(i.id):"/storage?view=contents"} state={i.tote?{fromContents:true}:undefined} className={list?"w-24 shrink-0":"block"}>{i.thumb?<img src={i.thumb} alt="" loading="lazy" className="aspect-square w-full rounded object-cover bg-gray-950"/>:<Package className="w-12 h-12 text-gray-500"/>}</Link><div className="min-w-0 space-y-1">
      <h3 className="font-semibold text-white break-words">{i.name}</h3><p className="text-sm text-gray-300 break-words">{i.description}</p>
      <p className="text-xs text-gray-400">{({unknown:"Ownership not recorded",ak:"AK-owned",client:"Client-owned",third_party:"Third party"})[i.ownership_type]||"Ownership not recorded"} · {i.quantity==null?"Quantity unknown":"Qty "+i.quantity}{i.catalog_identified?" · Catalog identified":""}</p>
      <p className="text-xs text-blue-300">{[i.client_name,i.project_name].filter(Boolean).join(" · ")|| (i.tote?.client_name?"Tote: "+i.tote.client_name:"")}</p>
      <p className="text-sm text-gray-400">{i.tote?.location_path?.join(" › ")||i.location_name||"No location"}</p>
      {i.tote?<><Link className="block text-red-300 text-sm" state={{fromContents:true}} to={toteUrl(i.tote.id)+"&item="+encodeURIComponent(i.id)}>View item</Link><Link className="block text-sm underline" to={toteUrl(i.tote.id)}>{i.tote.short_code} · {i.tote.name}</Link></>:i.location_id?<Link className="text-sm underline" to={"/storage/location?id="+encodeURIComponent(i.location_id)}>View location</Link>:<p className="text-xs">No container assigned</p>}
    </div></article>)}</div>
    {query.hasNextPage&&<button className="w-full rounded border border-gray-700 p-3" disabled={query.isFetchingNextPage} onClick={()=>query.fetchNextPage()}>Load more</button>}
  </section>;
}

import { useState } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { Package } from "lucide-react";
import { storageMobile, toteUrl } from "@/lib/storageMobileApi";
import { useDebounced } from "./useDebounced";
import ToteRow from "./ToteRow";
export default function StorageBrowse({ locations = [], fixedLocationId = "" }) {
  const [params,setParams]=useSearchParams();
  const [localSearch,setLocalSearch]=useState("");
  const search=fixedLocationId?localSearch:params.get("q")||"";
  const setSearch=value=>fixedLocationId?setLocalSearch(value):setParams(prev=>{const next=new URLSearchParams(prev);if(value)next.set("q",value);else next.delete("q");return next;},{replace:true});
  const selectedLocation=params.get("location_id")||"";
  const setLocation=value=>setParams(prev=>{const next=new URLSearchParams(prev);if(value)next.set("location_id",value);else next.delete("location_id");return next;},{replace:true});
  const location = fixedLocationId || selectedLocation;
  const [cards, setCards] = useState(true);
  const q = useDebounced(search.trim(), 300);
  const query = useInfiniteQuery({
    queryKey: ["storageBrowse", q, location],
    queryFn: ({pageParam}) => storageMobile("browse", {q, location_id: location, page: pageParam}),
    initialPageParam: 0,
    getNextPageParam: last => last.has_more ? last.page + 1 : undefined,
    staleTime: 0,
  });
  const rows = [...new Map((query.data?.pages.flatMap(p => p.results) || []).map(r => [r.id,r])).values()];
  return <section className="space-y-3">
    <div className="flex flex-wrap gap-2">
      <input aria-label="Find tote" className="min-w-0 flex-1 rounded border border-gray-700 bg-gray-900 p-3 text-white" placeholder={fixedLocationId?"Find totes at this location":"Tote, contents, part, client or photo text"} value={search} onChange={e=>setSearch(e.target.value)}/>
      {!fixedLocationId && <select aria-label="Physical location" className="max-w-full rounded border border-gray-700 bg-gray-900 p-3 text-white" value={location} onChange={e=>setLocation(e.target.value)}><option value="">All locations</option>{locations.filter(l=>l.active!==false&&!l.removal_state).map(l=><option key={l.id} value={l.id}>{l.location_area}</option>)}</select>}
      <button className="rounded border border-gray-700 px-3 text-white" onClick={()=>setCards(v=>!v)}>{cards?"List view":"Card view"}</button>
    </div>
    {query.isLoading && <p>Loading totes…</p>}
    {query.isError && <p role="alert">{query.error.message} <button onClick={()=>query.refetch()}>Retry</button></p>}
    {query.isSuccess && !rows.length && <p>No matching totes on loaded pages.</p>}
    <div className={cards?"grid gap-3 sm:grid-cols-2 xl:grid-cols-3":"space-y-2"}>
      {rows.map(t=>cards?<Link key={t.id} to={toteUrl(t.id)} className="min-w-0 overflow-hidden rounded-xl border border-gray-700 bg-gray-900 p-3 space-y-2">
        <div className="grid grid-cols-3 gap-1">{t.thumbs?.length?t.thumbs.map((url,i)=><img key={i} src={url} loading="lazy" alt="" className="aspect-square w-full rounded object-cover"/>):<Package className="h-12 w-12 text-gray-500"/>}</div>
        <p className="text-xs text-red-300 font-mono">{t.short_code}</p><h3 className="font-semibold text-white break-words">{t.name}</h3>
        <p className="text-sm text-gray-400">{t.location_path?.join(" › ")||"No location"}</p>
        <p className="text-sm text-blue-300">{[t.client_name,t.project_name].filter(Boolean).join(" · ")}</p>
        {t.matches?.length>0&&<p className="text-xs text-blue-300">{t.matches.join(" · ")}</p>}
        <p className="text-sm text-gray-300 break-words">{t.contents_preview?.join(", ")||"No documented item preview"}</p>
      </Link>:<ToteRow key={t.id} tote={t}/>)}
    </div>
    {query.hasNextPage&&<button className="w-full rounded border border-gray-700 p-3" disabled={query.isFetchingNextPage} onClick={()=>query.fetchNextPage()}>Load more</button>}
  </section>;
}

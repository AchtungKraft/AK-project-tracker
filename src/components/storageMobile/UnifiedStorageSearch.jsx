import { useInfiniteQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { Package, MapPin } from "lucide-react";
import { storageMobile, toteUrl } from "@/lib/storageMobileApi";
import { locationUrl } from "@/lib/storageLocationsApi";
import useLocationTree from "./locations/useLocationTree";
import ToteRow from "./ToteRow";
import PhotoTextMatch from "./PhotoTextMatch";

export default function UnifiedStorageSearch({q, locationId=""}) {
  const [params,setParams]=useSearchParams();
  const modes={"location-tote":["location","tote"],"tote-location":["tote","location"],"client-tote":["client","tote"],"project-tote":["project","tote"],"location":["location"],"tote":["tote"],"client":["client"],"project":["project"],"flat":[]};
  const mode=Object.hasOwn(modes,params.get("group"))?params.get("group"):"location-tote";
  const tree=useLocationTree();
  const totes=useInfiniteQuery({queryKey:["storageMobileSearch",q,locationId],queryFn:({pageParam})=>storageMobile(q.length>=2?"search":"browse",{q,location_id:locationId,page:pageParam}),initialPageParam:0,getNextPageParam:p=>p.has_more?p.page+1:undefined,enabled:q.length>=2||!!locationId});
  const items=useInfiniteQuery({queryKey:["storageUnifiedItems",q,locationId],queryFn:({pageParam})=>storageMobile("browse_contents",{q,location_id:locationId,page:pageParam}),initialPageParam:0,getNextPageParam:p=>p.has_more?p.page+1:undefined,enabled:q.length>=2||!!locationId});
  const rows=query=>[...new Map((query.data?.pages.flatMap(p=>p.results)||[]).map(r=>[r.id,r])).values()];
  const ts=rows(totes),is=rows(items);
  const matched=new Set([...ts,...is].map(r=>r.location_id).filter(Boolean));
  const locs=(tree.data||[]).filter(l=>l.active!==false&&!l.removal_state&&(!locationId||l.id===locationId)&&(matched.has(l.id)||[l.location_area,l.short_code].some(v=>String(v||"").toLowerCase().includes(q.toLowerCase()))));
  const status=(query,rs,label)=><>{query.isLoading?<p className="text-gray-400">Searching…</p>:query.isError?<p role="alert">{query.error.message} <button onClick={()=>query.refetch()}>Retry</button></p>:!rs.length?<p className="text-gray-400">No matching {label}.</p>:null}</>;
  const more=(query,label)=>query.hasNextPage&&<button className="w-full rounded border border-gray-700 p-3" disabled={query.isFetchingNextPage} onClick={()=>query.fetchNextPage()}>{query.isFetchingNextPage?"Loading…":"Load more "+label}</button>;
  if(q.length<2&&!locationId)return <p className="text-sm text-gray-400">Enter at least two characters.</p>;
  const entries=is.map(i=>({key:"item:"+i.id,item:i,tote:i.tote,location_id:i.location_id,location_name:i.location_name,client_name:i.client_name,project_name:i.project_name}));
  const represented=new Set(is.map(i=>i.tote?.id).filter(Boolean));
  ts.forEach(t=>{if(!represented.has(t.id)||t.photo_match||!q)entries.push({key:"tote:"+t.id,tote:t,location_id:t.location_id,location_name:t.location_name,client_name:t.client_name,project_name:t.project_name});});
  const groupInfo=(r,dim)=>{
    const t=r.tote;
    if(dim==="location"){const id=r.location_id||t?.location_id;return {key:id||"none",label:t?.location_path?.join(" › ")||r.location_name||"Unassigned location",url:id?locationUrl(id):null};}
    if(dim==="tote")return {key:t?.id||"none",label:t?[t.short_code,t.name].filter(Boolean).join(" · "):"No tote assigned",url:t?toteUrl(t.id):null};
    const own=r[dim+"_name"], inherited=t?.[dim+"_name"];
    const label=own|| (inherited?"Tote association: "+inherited:"No "+dim+" recorded");
    return {key:label,label};
  };
  const renderEntry=r=>r.item?<article key={r.key} className="min-w-0 rounded-xl border border-gray-700 bg-gray-900"><Link to={r.tote?toteUrl(r.tote.id)+"&item="+encodeURIComponent(r.item.id):r.location_id?locationUrl(r.location_id):"/storage?view=contents&q="+encodeURIComponent(q)} state={r.tote?{fromContents:true}:undefined} className="flex gap-3 items-center min-w-0 p-3 hover:bg-gray-800 rounded-t-xl">{r.item.thumb?<img src={r.item.thumb} alt="" loading="lazy" className="w-20 h-20 rounded object-cover shrink-0"/>:<Package className="w-12 h-12 shrink-0 text-gray-500"/>}<div className="min-w-0"><h3 className="font-semibold break-words">{r.item.name}</h3><p className="text-xs text-gray-400 break-words">{r.tote?.name||"No tote assigned"} · {groupInfo(r,"location").label}</p><p className="text-xs text-blue-300">{groupInfo(r,"client").label} · {groupInfo(r,"project").label}</p><p className="text-xs text-gray-400">{r.item.quantity==null?"Quantity unknown":"Qty "+r.item.quantity}</p></div></Link><div className="flex flex-wrap gap-x-4 gap-y-2 border-t border-gray-800 px-3 py-2 text-xs">{r.tote&&<Link className="text-blue-300 underline" to={toteUrl(r.tote.id)}>Open tote</Link>}{r.location_id&&<Link className="text-blue-300 underline" to={locationUrl(r.location_id)}>Open location</Link>}{!r.tote&&<span className="text-gray-400">Loose property · location view</span>}</div></article>:<div key={r.key}>{r.tote.thumbs?.length>0&&<Link to={toteUrl(r.tote.id)} className="grid grid-cols-3 gap-1 mb-1">{r.tote.thumbs.map((url,i)=><img key={i} src={url} alt="Tote photo" loading="lazy" className="aspect-square w-full rounded object-cover"/>)}</Link>}<ToteRow tote={r.tote}/>{r.tote.photo_match&&<PhotoTextMatch tote={r.tote} match={r.tote.photo_match}/>}</div>;
  const renderGroups=(rs,dims)=>{
    if(!dims.length)return <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">{rs.map(renderEntry)}</div>;
    const groups=new Map();
    rs.forEach(r=>{const info=groupInfo(r,dims[0]);if(!groups.has(info.key))groups.set(info.key,{...info,rows:[]});groups.get(info.key).rows.push(r);});
    return [...groups.values()].sort((a,b)=>a.label.localeCompare(b.label)).map(g=><section key={g.key} className="space-y-3 rounded-xl border border-gray-700 p-3"><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold text-white">{g.label} <span className="text-xs text-gray-400">· {g.rows.filter(r=>r.item).length} items loaded</span></h2>{g.url&&<Link to={g.url} className="text-sm text-blue-300 underline">Open {dims[0]}</Link>}</div>{renderGroups(g.rows,dims.slice(1))}</section>);
  };
  return <div className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-2"><span className="text-sm text-gray-300">{is.length} items · {new Set([...ts.map(t=>t.id),...is.map(i=>i.tote?.id).filter(Boolean)]).size} totes loaded</span><label className="flex items-center gap-2 text-sm">Group by <select value={mode} onChange={e=>setParams(prev=>{const next=new URLSearchParams(prev);next.set("group",e.target.value);return next;},{replace:true})} className="rounded border border-gray-700 bg-gray-900 p-2"><option value="location-tote">Location → Tote</option><option value="tote-location">Tote → Location</option><option value="client-tote">Client → Tote</option><option value="project-tote">Project → Tote</option><option value="location">Location only</option><option value="tote">Tote only</option><option value="client">Client only</option><option value="project">Project only</option><option value="flat">No grouping</option></select></label></div>
    <p className="text-xs text-gray-400">Documented property, not available inventory. Groups reflect loaded results.</p>
    {status(totes,ts,"totes")}{status(items,is,"items")}
    {renderGroups(entries,modes[mode])}
    {more(totes,"totes")}{more(items,"items")}
    {locs.filter(l=>!matched.has(l.id)).map(l=><Link key={l.id} to={locationUrl(l.id)} className="flex gap-3 items-center rounded-xl border border-gray-700 bg-gray-900 p-3"><MapPin className="w-5 h-5 text-red-300"/><span>{l.location_area} · matching location name</span></Link>)}
  </div>;
}

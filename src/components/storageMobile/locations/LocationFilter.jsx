import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export function orderedLocations(locations) {
  const active=locations.filter(l=>l.active!==false&&!l.removal_state);
  const ids=new Set(active.map(l=>l.id)), children=new Map(), seen=new Set(), rows=[];
  for(const l of active){const parent=ids.has(l.parent_id)&&l.parent_id!==l.id?l.parent_id:null; if(!children.has(parent))children.set(parent,[]);children.get(parent).push(l);}
  for(const list of children.values())list.sort((a,b)=>String(a.location_area||"").localeCompare(String(b.location_area||""),undefined,{numeric:true}));
  const visit=(l,depth,path)=>{if(seen.has(l.id))return;seen.add(l.id);const name=l.location_area||l.short_code||"Unnamed location";const full=[...path,name];rows.push({ ...l,depth,path:full,hasChildren:!!children.get(l.id)?.length });for(const c of children.get(l.id)||[])visit(c,depth+1,full);};
  for(const l of children.get(null)||[])visit(l,0,[]);
  for(const l of active)visit(l,0,[]);
  return rows;
}
export default function LocationFilter({locations=[],value="",onChange}){
  const rows=orderedLocations(locations), selected=rows.find(l=>l.id===value);
  return <Select value={value||"__all__"} onValueChange={v=>onChange(v==="__all__"?"":v)}>
    <SelectTrigger aria-label="Physical location" className="w-full sm:w-72 min-w-0 h-12 bg-gray-900 border-gray-700 text-white"><span className="truncate text-left">{selected?selected.path.join(" › "):value?"Selected location":"All locations"}</span></SelectTrigger>
    <SelectContent className="max-h-[min(60vh,420px)] max-w-[calc(100vw-2rem)] bg-gray-950 border-gray-700 text-white">
      <SelectItem value="__all__">All locations</SelectItem>
      {rows.map(l=><SelectItem key={l.id} value={l.id} textValue={l.path.join(" › ")}><span style={{paddingLeft:Math.min(l.depth,8)*14}} className={l.depth===0?"font-semibold text-red-300":l.hasChildren?"font-medium text-blue-200":"text-gray-200"}>{l.depth>0?"↳ ":""}{l.location_area||l.short_code||"Unnamed location"}</span></SelectItem>)}
    </SelectContent>
  </Select>;
}

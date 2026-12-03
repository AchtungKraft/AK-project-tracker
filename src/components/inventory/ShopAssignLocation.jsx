import { useEffect, useMemo, useRef, useState } from "react";
import { base44 } from "@/api/base44Client";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, CheckCircle2, ChevronDown, ChevronRight, CircleAlert, MapPin, Package, Search, ScanLine, Star, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import QRScanner from "./QRScanner";
import { resolveStorageScan } from "@/lib/resolveStorageScan";
import { buildLocationPath, buildLocationPathString } from "./locationTypeConfig";
import useLocationFavorites from "./useLocationFavorites";
import RelocateRecordDialog from "./relocate/RelocateRecordDialog";

/**
 * Shop shortcut for loose inventory that has no real physical shelf.
 * Only invokes the canonical transferInventoryBatch backend.
 * No direct InventoryItem quantity/entity writes in the browser.
 */
export default function ShopAssignLocation({ locations=[], inventoryItems=[], parts=[], containers=[], initialPartId=null, initialSourceId=null, onClose, onNavigate }) {
  const qc=useQueryClient();
  const {favorites,recents,addRecent}=useLocationFavorites();
  const legacy=useMemo(()=>locations.find(l=>l.location_area==='UNASSIGNED_SYSTEM'&&l.active!==false),[locations]);
  const [source,setSource]=useState(initialSourceId === 'unassigned' ? 'none' :
    initialSourceId && legacy?.id===initialSourceId ? 'legacy' : (legacy ? 'legacy' : 'none'));
  const [step,setStep]=useState('items');
  const preselectedRef=useRef(false);
  const [itemSearch,setItemSearch]=useState('');
  const [destinationSearch,setDestinationSearch]=useState('');
  const [selectedAreaId,setSelectedAreaId]=useState(null);
  const [showAllDestinations,setShowAllDestinations]=useState(false);
  const [destination,setDestination]=useState(null);
  const [selected,setSelected]=useState(new Map());
  const [scanOpen,setScanOpen]=useState(false);
  const [relocateId,setRelocateId]=useState(null);
  const [scanError,setScanError]=useState('');
  const [busy,setBusy]=useState(false);
  const [result,setResult]=useState(null);
  const [submittedLines,setSubmittedLines]=useState([]); // immutable receipt, survives post-move inventory refetch
  const batchKey=useRef(null);
  const scrollRef=useRef(null);
  useEffect(()=>{ if(scrollRef.current)scrollRef.current.scrollTop=0; },[step]);
  const navigateArea=(id)=>{
    setSelectedAreaId(id);setShowAllDestinations(false);
    if(scrollRef.current)scrollRef.current.scrollTop=0;
  };

  const partsById=useMemo(()=>new Map(parts.map(p=>[p.id,p])),[parts]);
  const countBySource=useMemo(()=>{
    const tally={legacy:0,none:0};
    for(const i of inventoryItems){
      if(i.container_id || !((i.quantity_on_hand||0)>(i.quantity_reserved||0)))continue;
      if(legacy && i.location_id===legacy.id)tally.legacy++;
      else if(!i.location_id)tally.none++;
    }
    return tally;
  },[inventoryItems,legacy]);
  // Fully reserved records are listed too: they can't be part of a quantity transfer, but can be relocated whole.
  const itemRows=useMemo(()=>inventoryItems
    .filter(i=>!i.container_id && (i.quantity_on_hand||0)>0 &&
      (source==='none'?!i.location_id:i.location_id===legacy?.id))
    .map(i=>({i,part:partsById.get(i.part_id)}))
    .sort((a,b)=>(a.part?.part_name||'').localeCompare(b.part?.part_name||'')),[inventoryItems,source,legacy,partsById]);
  useEffect(()=>{
    if(!initialPartId || preselectedRef.current || itemRows.length===0)return;
    const matching=itemRows.filter(({i})=>i.part_id===initialPartId);
    if(!matching.length)return;
    preselectedRef.current=true;
    setSelected(new Map(matching.map(({i})=>[i.id,(i.quantity_on_hand||0)-(i.quantity_reserved||0)])));
  },[initialPartId,itemRows]);
  const filteredItems=useMemo(()=>{
    const q=itemSearch.trim().toLowerCase();
    return itemRows.filter(({i,part})=>!q||[part?.part_name,part?.vendor_part_number,i.part_id].some(s=>String(s||'').toLowerCase().includes(q)));
  },[itemRows,itemSearch]);
  const lineRows=useMemo(()=>itemRows.filter(({i})=>selected.has(i.id))
    .map(({i,part})=>({i,part,qty:selected.get(i.id)||0}))
    .filter(x=>x.qty>0),[itemRows,selected]);
  const totalQty=lineRows.reduce((sum,x)=>sum+x.qty,0);
  const availableLocs=useMemo(()=>locations.filter(l=>l.active!==false && l.id!==legacy?.id && l.location_area!=='UNASSIGNED_SYSTEM' &&
    l.location_type!=='receiving'),[locations,legacy]);
  const locationById=useMemo(()=>new Map(locations.map(l=>[l.id,l])),[locations]);
  const getRoot=(id)=>{
    let cursor=id;const visited=new Set();
    while(cursor && !visited.has(cursor)){
      visited.add(cursor);
      const loc=locationById.get(cursor);
      if(!loc?.parent_id || !locationById.has(loc.parent_id))return cursor;
      cursor=loc.parent_id;
    }
    return cursor;
  };
  const areaOptions=useMemo(()=>availableLocs.filter(l=>getRoot(l.id)===l.id)
    .sort((a,b)=>a.location_area.localeCompare(b.location_area)),[availableLocs,locationById]);
  const childCounts=useMemo(()=>{
    const counts=new Map();
    for(const loc of availableLocs){
      if(loc.parent_id && locationById.has(loc.parent_id))counts.set(loc.parent_id,(counts.get(loc.parent_id)||0)+1);
    }
    return counts;
  },[availableLocs,locationById]);
  const selectedArea=selectedAreaId?locationById.get(selectedAreaId):null;
  const areaPath=useMemo(()=>selectedAreaId?buildLocationPath(selectedAreaId,locations):[],[selectedAreaId,locations]);
  const quickDestinations=useMemo(()=>{
    const byId=new Map(availableLocs.map(l=>[l.id,l]));
    return [...new Set([...favorites,...recents])].map(id=>byId.get(id)).filter(Boolean).slice(0,8);
  },[availableLocs,favorites,recents]);
  const destinations=useMemo(()=>{
    const q=destinationSearch.trim().toLowerCase();
    if(q)return availableLocs.filter(l=>[l.location_area,l.short_code,buildLocationPathString(l.id,locations)].some(s=>String(s||'').toLowerCase().includes(q)))
      .sort((a,b)=>buildLocationPathString(a.id,locations).localeCompare(buildLocationPathString(b.id,locations))).slice(0,80);
    // Browse one hierarchy level at a time rather than flattening every descendant.
    // The parent remains available via the separate "Store directly here" action.
    if(selectedAreaId)return availableLocs.filter(l=>l.parent_id===selectedAreaId)
      .sort((a,b)=>a.location_area.localeCompare(b.location_area));
    return showAllDestinations?availableLocs.slice().sort((a,b)=>buildLocationPathString(a.id,locations).localeCompare(buildLocationPathString(b.id,locations))).slice(0,80):[];
  },[destinationSearch,availableLocs,locations,locationById,selectedAreaId,showAllDestinations]);

  const toggle=(i)=>{
    if(step!=='items')return;
    const avail=(i.quantity_on_hand||0)-(i.quantity_reserved||0);
    setSelected(old=>{
      const next=new Map(old);
      if(next.has(i.id))next.delete(i.id);
      else if(avail>0)next.set(i.id,avail);
      return next;
    });
  };
  const setQuantity=(i,raw)=>{
    const max=(i.quantity_on_hand||0)-(i.quantity_reserved||0);
    const qty=Math.max(0,Math.min(max,Math.floor(Number(raw)||0)));
    setSelected(old=>{const n=new Map(old);if(qty>0)n.set(i.id,qty);else n.delete(i.id);return n;});
  };
  const chooseSource=(next)=>{
    if(busy||next===source)return;
    setSource(next);setSelected(new Map());setDestination(null);setResult(null);setSubmittedLines([]);batchKey.current=null;setStep('items');
  };
  const chooseDestination=(loc)=>{
    if(!loc||loc.active===false||loc.id===legacy?.id||loc.location_type==='receiving'){
      setScanError('Choose a physical shelf or storage location, not Receiving or Unassigned.');
      return;
    }
    setScanError('');setDestination(loc);batchKey.current=null;setStep('review');setScanOpen(false);
  };
  const handleScan=(code)=>{
    const found=resolveStorageScan(code,{locations,containers,inventoryItems:[]});
    if(!found.valid){setScanError(found.error||'Unrecognized location QR');setScanOpen(false);return;}
    if(found.entity_type!=='LOCATION'){setScanError('This action assigns loose stock to a location. Scan a shelf or rack label, not a box.');setScanOpen(false);return;}
    chooseDestination(found.entity);
  };
  const submit=async()=>{
    if(busy||!destination||lineRows.length===0)return;
    if(!batchKey.current)batchKey.current='shop_assign_'+crypto.randomUUID().replace(/-/g,'');
    // Keep a receipt snapshot: the live unassigned items disappear from source
    // immediately after a successful move and query-cache refresh.
    const receiptLines=lineRows.map(({i,part,qty})=>({id:i.id,name:part?.part_name||i.part_id,qty}));
    setSubmittedLines(receiptLines);
    setBusy(true);
    try{
      const payload={
        transfer_type:'inventory_move',
        batch_id:batchKey.current,
        ...(source==='legacy'?{source_location_id:legacy.id}:{source_unassigned_only:true}),
        destination_location_id:destination.id,
        destination_container_id:null,
        notes:'Shop assign-location workflow',
        lines:lineRows.map(({i,qty})=>({inventory_item_id:i.id,part_id:i.part_id,qty})),
      };
      const raw=await base44.functions.invoke('transferInventoryBatch',payload);
      const res=raw?.data||raw;
      if(!res || (res.error && res.executed==null))throw new Error(res?.error||'Move could not be confirmed');
      setResult(res);setStep('result');
      if(res.executed>0 || res.idempotent_hit){
        qc.invalidateQueries({queryKey:['inventoryItems']});
        qc.invalidateQueries({queryKey:['inventoryTransfers']});
      }
      if(res.success){
        addRecent(destination.id);
        toast.success('Stock assigned to '+(destination.location_area||'destination'));
      }
      else toast.error('Location assignment incomplete. Review the result before retrying.');
    }catch(err){
      // Network ambiguity: never silently retry with a different batch key.
      setResult({success:false,uncertain:true,error:err.message,executed:0,failed:lineRows.length});
      setStep('result');
      toast.error('Could not verify the move. Check stock history before repeating.');
    }finally{setBusy(false);}
  };
  const close=()=>{if(!busy)onClose?.();};
  const sourceLabel=source==='legacy'?'Unassigned Stock':'No Location Set';

  return <div className="fixed inset-0 z-[85] bg-[#0d1421] text-white flex flex-col" role="dialog" aria-modal="true" aria-label="Assign stock to a location">
    <div className="shrink-0 border-b border-gray-700 bg-gray-900/95 px-3 sm:px-6 py-3">
      <div className="max-w-4xl mx-auto flex items-center gap-3">
        <Button size="icon" variant="ghost" onClick={step==='items'||step==='result'?close:()=>setStep(step==='review'?'destination':'items')} disabled={busy} className="h-9 w-9">
          {step==='items'||step==='result'?<X className="w-5 h-5"/>:<ArrowLeft className="w-5 h-5"/>}
        </Button>
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-semibold truncate">Assign Stock Location</h2>
          <p className="text-xs text-gray-400">Select parts → Choose shelf → Confirm · uses existing stock-transfer rules</p>
        </div>
        <div className="shrink-0 rounded bg-amber-950/40 text-amber-300 text-xs px-2 py-1">{step==='items'?'1 / 3':step==='destination'?'2 / 3':step==='review'?'3 / 3':'Complete'}</div>
      </div>
    </div>
    <div ref={scrollRef} className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
      <div className="max-w-4xl mx-auto px-3 sm:px-6 py-4 space-y-4">
        {step==='items'&&<>
          <div className="grid grid-cols-2 gap-2">
            <button onClick={()=>chooseSource('legacy')} disabled={!legacy||busy}
              className={`rounded-lg p-3 border text-left ${source==='legacy'?'border-amber-500 bg-amber-950/20':'border-gray-700 bg-gray-900/50'}`}>
              <span className="text-sm font-medium block">Unassigned Stock</span>
              <span className="text-xs text-gray-400">{countBySource.legacy} movable lines</span>
            </button>
            <button onClick={()=>chooseSource('none')} disabled={busy}
              className={`rounded-lg p-3 border text-left ${source==='none'?'border-amber-500 bg-amber-950/20':'border-gray-700 bg-gray-900/50'}`}>
              <span className="text-sm font-medium block">No Location Set</span>
              <span className="text-xs text-gray-400">{countBySource.none} movable lines</span>
            </button>
          </div>
          <p className="text-xs text-gray-400">Tick a line to transfer its available quantity. Use <strong className="text-gray-200">Move all</strong> to relocate the whole record, reserved units included. For client parts or take-offs that are not inventory, scan a labeled box and use Document Contents.</p>
          <div className="flex gap-2 items-center">
            <div className="relative flex-1">
              <Search className="absolute top-1/2 left-3 -translate-y-1/2 w-4 h-4 text-gray-500"/>
              <Input value={itemSearch} onChange={e=>setItemSearch(e.target.value)} placeholder="Find a part or number…" className="pl-9 h-11 bg-gray-900 border-gray-700"/>
            </div>
            {selected.size>0&&<Button size="sm" variant="ghost" className="h-11 shrink-0 text-gray-400" onClick={()=>setSelected(new Map())}>Clear</Button>}
            <Button size="sm" variant="outline" className="h-11 shrink-0" onClick={()=>{
              const next=new Map(selected);
              for(const {i} of filteredItems){const a=(i.quantity_on_hand||0)-(i.quantity_reserved||0);if(a>0)next.set(i.id,a);}
              setSelected(next);
            }}>Select shown</Button>
          </div>
          <div className="space-y-2">
            {filteredItems.length===0&&<div className="rounded-lg border border-gray-800 p-8 text-center text-sm text-gray-400">
              No movable stock found for {sourceLabel.toLowerCase()}.
            </div>}
            {filteredItems.map(({i,part})=>{
              const avail=(i.quantity_on_hand||0)-(i.quantity_reserved||0);
              const picked=selected.has(i.id);
              return <div key={i.id} className={`rounded-lg border p-3 ${picked?'border-amber-600 bg-amber-950/10':'border-gray-800 bg-gray-900/40'}`}>
                <div className="flex gap-3 items-center">
                  <input type="checkbox" checked={picked} disabled={avail<=0} onChange={()=>toggle(i)} className="w-5 h-5 accent-amber-500 shrink-0 disabled:opacity-30" aria-label={`Select ${part?.part_name||'part'}`}/>
                  {(part?.featured_photo||part?.photos?.[0])?
                    <img src={part.featured_photo||part.photos[0]} alt="" className="w-11 h-11 rounded object-cover shrink-0"/>:
                    <div className="w-11 h-11 rounded bg-gray-800 flex items-center justify-center shrink-0"><Package className="w-5 h-5 text-gray-600"/></div>}
                  <button className="flex-1 min-w-0 text-left" onClick={()=>toggle(i)}>
                    <span className="text-sm font-semibold block break-words">{part?.part_name||'Unknown catalog part'}</span>
                    <span className="text-xs text-gray-400 block">{part?.vendor_part_number||i.part_id} · {i.quantity_on_hand||0} on hand · {i.quantity_reserved||0} reserved · {avail} available</span>
                  </button>
                  {!picked&&<Button type="button" size="sm" variant="outline" className="h-10 shrink-0 text-xs" disabled={busy} onClick={()=>setRelocateId(i.id)}>Move all</Button>}
                  {picked&&<div className="shrink-0">
                    <label className="text-[10px] text-gray-400 block text-right" htmlFor={`qty-${i.id}`}>Move qty</label>
                    <input id={`qty-${i.id}`} type="number" inputMode="numeric" min="1" max={avail}
                      value={selected.get(i.id)} onChange={e=>setQuantity(i,e.target.value)}
                      className="w-16 h-10 bg-gray-800 text-white rounded border border-gray-600 text-center text-sm"/>
                  </div>}
                </div>
              </div>;
            })}
          </div>
        </>}
        {step==='destination'&&<>
          <p className="text-sm text-gray-300"><strong>{lineRows.length} stock {lineRows.length===1?'line':'lines'}</strong> · {totalQty} {totalQty===1?'unit':'units'} from {sourceLabel}</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <Button className="h-12 gap-2" onClick={()=>{setScanError('');setScanOpen(true)}}><ScanLine className="w-5 h-5"/>Scan destination QR</Button>
            <div className="relative"><Search className="absolute top-1/2 left-3 -translate-y-1/2 w-4 h-4 text-gray-500"/>
              <Input value={destinationSearch} onChange={e=>setDestinationSearch(e.target.value)} placeholder="Search every shelf, area or project…" className="pl-9 h-12 bg-gray-900 border-gray-700"/></div>
          </div>
          {scanError&&<p className="text-amber-300 text-sm">{scanError}</p>}
          <p className="text-xs text-gray-500">Find the physical destination. Receiving and Unassigned are not available for this action.</p>
          {!destinationSearch.trim() && <>
            {!selectedAreaId && quickDestinations.length>0 && <section className="space-y-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-gray-200"><Star className="w-4 h-4 text-amber-400"/> Saved and recent locations</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {quickDestinations.map(loc=><button type="button" key={loc.id} onClick={()=>chooseDestination(loc)}
                  className="flex items-center gap-2 rounded-lg border border-gray-700 bg-gray-900/50 hover:border-amber-600 p-3 text-left min-w-0">
                  <MapPin className="w-4 h-4 text-amber-400 shrink-0"/>
                  <span className="min-w-0 flex-1"><span className="block text-sm font-medium truncate">{loc.location_area}</span>
                    <span className="block text-[11px] text-gray-500 truncate">{buildLocationPathString(loc.id,locations)}</span></span>
                  <ArrowRight className="w-4 h-4 shrink-0 text-gray-500"/>
                </button>)}
              </div>
            </section>}
            <section className="space-y-2">
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-sm font-semibold text-gray-200">Browse by shop area</h3>
                {selectedAreaId && <button type="button" className="text-xs text-amber-300 hover:underline" onClick={()=>navigateArea(null)}>All areas</button>}
              </div>
              {!selectedAreaId && <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {areaOptions.map(area=><button key={area.id} type="button" onClick={()=>navigateArea(area.id)}
                  className="text-left min-w-0 p-3 h-14 flex items-center gap-2 rounded-lg border border-gray-700 bg-gray-900/60 hover:border-amber-600">
                  <MapPin className="w-4 h-4 text-amber-400 shrink-0"/>
                  <span className="text-sm font-medium truncate">{area.location_area}</span>
                  <ArrowRight className="ml-auto w-3.5 h-3.5 text-gray-500 shrink-0"/>
                </button>)}
              </div>}
              {selectedAreaId && <div className="rounded-lg border border-amber-900/40 bg-amber-950/10 p-3 space-y-3">
                <nav aria-label="Storage location hierarchy" className="flex items-center flex-wrap gap-1 text-xs">
                  <button type="button" onClick={()=>navigateArea(null)} className="text-amber-300 hover:underline">All areas</button>
                  {areaPath.map(node=><span key={node.id} className="inline-flex items-center gap-1 min-w-0">
                    <ChevronRight className="w-3.5 h-3.5 text-gray-500"/>
                    <button type="button" onClick={()=>navigateArea(node.id)}
                      aria-current={node.id===selectedAreaId?'location':undefined}
                      className={node.id===selectedAreaId?'text-white font-semibold':'text-amber-300 hover:underline'}>
                      {node.name}
                    </button>
                  </span>)}
                </nav>
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white">{selectedArea?.location_area}</p>
                    <p className="text-xs text-gray-400">{childCounts.get(selectedAreaId)||0} sublocations · Choose a specific spot below.</p>
                  </div>
                  <Button type="button" variant="outline" size="sm" className="h-9 shrink-0 text-xs border-gray-700 text-gray-300"
                    onClick={()=>chooseDestination(selectedArea)}>
                    Store directly here
                  </Button>
                </div>
              </div>}
            </section>
            {!selectedAreaId && <button type="button" onClick={()=>setShowAllDestinations(v=>!v)}
              className="text-sm text-gray-300 flex items-center gap-2 hover:text-white py-2">
              <ChevronDown className={`w-4 h-4 transition-transform ${showAllDestinations?'rotate-180':''}`}/>
              {showAllDestinations?'Hide full location list':'View all locations'}
            </button>}
          </>}
          {(destinationSearch.trim() || selectedAreaId || showAllDestinations) && <div className="space-y-1">
            <div className="text-xs text-gray-400 font-medium pb-1">
              {destinationSearch.trim()?'Search results':selectedAreaId?'Choose a storage spot':'All locations'} · {destinations.length}{destinations.length===80?' shown (search to narrow)':''}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {destinations.map(loc=>{
                const children=childCounts.get(loc.id)||0;
                const browse=!!selectedAreaId&&!destinationSearch.trim()&&children>0;
                return <div key={loc.id} className="rounded-lg border border-gray-800 bg-gray-900/45 hover:border-amber-700 min-w-0 overflow-hidden">
                  <button type="button" onClick={()=>browse?navigateArea(loc.id):chooseDestination(loc)}
                    className="w-full min-h-[78px] p-3 text-left flex items-start gap-2 focus-visible:outline-2 focus-visible:outline-amber-500">
                    <MapPin className="w-4 h-4 shrink-0 mt-0.5 text-amber-400"/>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold leading-snug break-words">{loc.location_area}</span>
                      {!selectedAreaId||destinationSearch.trim()?
                        <span className="block text-[11px] text-gray-500 leading-snug mt-1 break-words">{buildLocationPathString(loc.id,locations)}</span>:
                        <span className="block text-[11px] text-gray-500 mt-1">{children>0?children+' more locations · Browse':'Select this location'}</span>}
                      {loc.project_id&&<span className="block text-[10px] text-indigo-300 mt-1">Project storage</span>}
                    </span>
                    {browse?<ChevronRight className="w-4 h-4 shrink-0 mt-1 text-amber-400"/>:
                      <ArrowRight className="w-4 h-4 shrink-0 mt-1 text-gray-400"/>}
                  </button>
                  {browse&&<button type="button" onClick={()=>chooseDestination(loc)}
                    className="block w-full border-t border-gray-800 py-2 px-3 text-left text-xs text-gray-400 hover:text-white hover:bg-gray-800/50">
                    Store directly in {loc.location_area}
                  </button>}
                </div>;
              })}
            </div>
            {destinations.length===0&&<p className="text-sm text-gray-500 py-8 text-center">No sublocations here. Use “Store directly here” above, or go back and choose another area.</p>}
          </div>}
        </>}
        {step==='review'&&<>
          <div className="rounded-xl border border-amber-800/60 bg-amber-950/15 p-4 space-y-3">
            <div className="text-[11px] uppercase tracking-wide text-gray-400">From</div>
            <p className="font-semibold">{sourceLabel}</p>
            <ArrowRight className="w-5 h-5 text-amber-400"/>
            <div className="text-[11px] uppercase tracking-wide text-gray-400">To</div>
            <p className="font-semibold text-lg">{destination?.location_area}</p>
            {destination?.project_id&&<p className="text-xs text-indigo-300">Project-specific storage — verify that this part belongs at this project location.</p>}
            <p className="text-xs text-gray-400">{buildLocationPathString(destination?.id,locations)}</p>
          </div>
          <div className="rounded-xl border border-gray-800 p-3">
            <h3 className="text-sm font-semibold mb-2">Confirm {lineRows.length} stock {lineRows.length===1?'line':'lines'} · {totalQty} {totalQty===1?'unit':'units'}</h3>
            <div className="space-y-2">
              {lineRows.map(({i,part,qty})=><div key={i.id} className="text-sm flex justify-between gap-3 border-b border-gray-800 pb-2">
                <span className="min-w-0">{part?.part_name||i.part_id}</span><span className="font-mono shrink-0">{qty}</span>
              </div>)}
            </div>
            <p className="text-xs text-gray-500 mt-3">Stock is relocated using the existing inventory transfer service. Reserved quantities remain protected.</p>
          </div>
        </>}
        {step==='result'&&<>
          <div className={`rounded-xl border p-5 space-y-3 ${result?.success?'border-green-800 bg-green-950/10':'border-amber-800 bg-amber-950/10'}`}>
            {result?.success?<CheckCircle2 className="w-9 h-9 text-green-400"/>:<CircleAlert className="w-9 h-9 text-amber-400"/>}
            <h3 className="text-xl font-semibold">{result?.success?'Location updated':result?.uncertain?'Move status needs verification':'Some items were not placed'}</h3>
            <p className="text-sm text-gray-300">{result?.executed||0} confirmed {result?.executed===1?'line':'lines'} moved · {result?.failed||0} failed</p>
            {result?.success && <div className="border-t border-green-900/40 pt-3 space-y-2">
              <div className="text-xs text-gray-400">From <strong className="text-gray-200">{sourceLabel}</strong> to</div>
              <div className="flex items-start gap-2"><MapPin className="w-5 h-5 text-green-400 shrink-0"/>
                <div><p className="font-semibold">{destination?.location_area}</p>
                  <p className="text-xs text-gray-400">{buildLocationPathString(destination?.id,locations)}</p></div>
              </div>
              {submittedLines.map(({id,name,qty})=><div key={id} className="flex justify-between gap-2 border-t border-gray-800/60 pt-2 text-sm">
                <span>{name}</span><strong className="shrink-0">{qty} {qty===1?'unit':'units'}</strong>
              </div>)}
            </div>}
            {result?.error&&<p className="text-sm text-amber-200">{result.error}</p>}
            {result?.errors?.length>0&&<div className="text-xs text-gray-400 space-y-1">{result.errors.map((e,index)=><p key={index}>Line {e.index+1}: {e.error}</p>)}</div>}
            {!result?.success&&<p className="text-xs text-amber-200">Do not repeat this transfer until you verify the actual stock state. The backend can partially execute a batch.</p>}
          </div>
        </>}
      </div>
    </div>
    {!scanOpen&&<div className="shrink-0 px-3 sm:px-6 py-3 border-t border-gray-700 bg-gray-900/90" style={{paddingBottom:'calc(env(safe-area-inset-bottom, 0px) + 12px)'}}>
      <div className="max-w-4xl mx-auto flex gap-2">
        {step==='items'&&<Button className="w-full h-12 font-semibold" disabled={!lineRows.length} onClick={()=>setStep('destination')}>
          Choose shelf for {lineRows.length} line{lineRows.length===1?'':'s'} · {totalQty} units <ArrowRight className="w-4 h-4 ml-2"/>
        </Button>}
        {step==='destination'&&<Button variant="outline" className="w-full h-12" onClick={()=>setStep('items')}>Back to selected parts</Button>}
        {step==='review'&&<>
          <Button variant="outline" disabled={busy} className="h-12 px-5" onClick={()=>setStep('destination')}>Change shelf</Button>
          <Button className="flex-1 h-12 font-semibold" disabled={busy} onClick={submit}>{busy?'Placing stock…':'Confirm Location Assignment'}</Button>
        </>}
        {step==='result'&&<>
          {result?.success&&<Button variant="outline" className="flex-1 h-12" onClick={()=>{onNavigate?.(destination.id);close()}}>View shelf</Button>}
          <Button className="flex-1 h-12" onClick={close}>{result?.success?'Done':'Close and review stock'}</Button>
        </>}
      </div>
    </div>}
    {scanOpen&&<div className="fixed inset-0 z-[90] bg-black"><QRScanner onScan={handleScan} onClose={()=>setScanOpen(false)}/></div>}
    {relocateId&&<RelocateRecordDialog inventoryItemId={relocateId} onClose={()=>setRelocateId(null)}
      onDone={(loc)=>{addRecent(loc.id);setSelected(old=>{const n=new Map(old);n.delete(relocateId);return n;});}}/>}
  </div>;
}
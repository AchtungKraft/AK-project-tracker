import { useMemo, useState } from "react";
import { Star, Clock, ChevronRight, ChevronDown, MapPin, PackageOpen, Camera, Search, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { getLocationTypeConfig, buildLocationPathString } from "./locationTypeConfig";
import LocationSearchResults from "./locations/LocationSearchResults";
import { findReceivingLocation } from "@/lib/receivingLocationResolver";
import { shopStorageName } from "./shopStorageNames";

/**
 * Desktop left panel — Navigate.
 * Persistent: favorites, recents, browse tree.
 */
export default function StorageNavigatePanel({
  favorites, recents, locations, locationPartCounts, showEmptyLocations,
  selectedLocationId, expandedLocations,
  onSelectLocation, onToggleExpand, onToggleFavorite, isFavorite, onToggleEmpty,
  inventoryItems, containers = [], onOpenPutAway, onOpenAssignLocation, onOpenDocumentBox,
}) {
  const [locQuery, setLocQuery] = useState('');
  const resolveLocation = (id) => locations.find(l => l.id === id && l.active !== false);
  const favLocs = favorites.map(resolveLocation).filter(Boolean);
  const recentLocs = recents.filter(id => !favorites.includes(id)).map(resolveLocation).filter(Boolean).slice(0, 6);
  const rootLocations = locations.filter(l => !l.parent_id && l.active).sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
  const unassignedCount = locationPartCounts['unassigned'] || 0;
  const containerCounts = useMemo(()=>{
    const results=new Map();const byId=new Map(locations.map(l=>[l.id,l]));
    for(const c of containers){
      if(c.active===false || c.status==='archived')continue;
      let id=c.location_id;const visited=new Set();
      while(id&&!visited.has(id)){
        visited.add(id);results.set(id,(results.get(id)||0)+1);id=byId.get(id)?.parent_id;
      }
    }
    return results;
  },[containers,locations]);
  const systemLoc = locations.find(l=>l.location_area==='UNASSIGNED_SYSTEM'&&l.active!==false);
  const needsPlacement = inventoryItems.filter(i=>!i.container_id && (i.quantity_on_hand||0)>(i.quantity_reserved||0) && (!i.location_id || i.location_id===systemLoc?.id)).length;

  const renderNode = (location, level = 0) => {
    const children = locations.filter(l => l.parent_id === location.id && l.active);
    const hasChildren = children.length > 0;
    const isExpanded = expandedLocations[location.id];
    const isSelected = selectedLocationId === location.id;
    const partCount = locationPartCounts[location.id] || 0;
    if (partCount === 0 && !containerCounts.has(location.id) && !showEmptyLocations) return null;

    return (
      <div key={location.id}>
        <div
          className={cn(
            "flex items-center gap-1.5 px-2 py-1.5 cursor-pointer transition-colors group text-sm",
            isSelected ? "bg-red-950/40 text-red-400" : "hover:bg-gray-800/50 text-gray-300",
            partCount === 0 && !containerCounts.has(location.id) && "opacity-50"
          )}
          style={{ paddingLeft: `${(level * 14) + 8}px` }}
          onClick={() => onSelectLocation(location.id)}
        >
          {hasChildren ? (
            <button onClick={(e) => { e.stopPropagation(); onToggleExpand(location.id); }} className="shrink-0 hover:text-red-400">
              {isExpanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
            </button>
          ) : <div className="w-3.5" />}
          {(() => { const tc = getLocationTypeConfig(location.location_type); const TI = tc.icon; return <TI className="w-3.5 h-3.5 shrink-0" style={{ color: location.color || tc.color }} />; })()}
          <span title={shopStorageName(location.location_area)} className={cn("flex-1 min-w-0 break-words line-clamp-2 leading-snug",
            level === 0 ? "font-semibold text-gray-100" : "text-gray-300", isSelected && "font-semibold text-red-300")}>{shopStorageName(location.location_area)}</span>
          <button onClick={(e) => { e.stopPropagation(); onToggleFavorite(location.id); }}
            className={cn("shrink-0 p-0.5", isFavorite(location.id) ? "text-yellow-500" : "text-gray-700 opacity-0 group-hover:opacity-100 hover:text-yellow-500")}>
            <Star className={cn("w-3 h-3", isFavorite(location.id) && "fill-yellow-500")} />
          </button>
          {partCount > 0 && <span className={cn("shrink-0 text-[10px] px-1.5 py-0 rounded-full min-w-[20px] text-center", isSelected ? "bg-red-600 text-white" : "bg-gray-800 text-gray-500")}>{partCount}</span>}
          {(containerCounts.get(location.id)||0)>0&&<span className="text-[10px] text-indigo-400 shrink-0">{containerCounts.get(location.id)} bx</span>}
        </div>
        {hasChildren && isExpanded && (
          <div className="border-l border-gray-800" style={{ marginLeft: `${(level * 14) + 14}px` }}>
            <div style={{ marginLeft: `-${(level * 14) + 14}px` }}>
              {children.sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0)).filter(c => showEmptyLocations || (locationPartCounts[c.id] || 0) > 0 || containerCounts.has(c.id)).map(c => renderNode(c, level + 1))}
            </div>
          </div>
        )}
      </div>
    );
  };

  // Put Away count
  const putAwayCount = useMemo(() => {
    const rcv = findReceivingLocation(locations);
    if (!rcv || !inventoryItems) return 0;
    return inventoryItems.filter(i => i.location_id === rcv.id && (i.quantity_on_hand || 0) > 0).length;
  }, [locations, inventoryItems]);

  return (
    <div className="flex flex-col h-full overflow-hidden text-[13px]">
      {/* Primary shop action: position loose unassigned stock before inventory browsing. */}
      {onOpenAssignLocation && <div className="px-2 pt-2">
        <button onClick={onOpenAssignLocation} className="w-full flex items-center gap-2 px-2 py-2.5 rounded-lg bg-amber-950/30 border border-amber-700/50 hover:bg-amber-950/60 text-left">
          <MapPin className="w-4 h-4 text-amber-400 shrink-0" />
          <span className="flex-1 text-sm font-semibold text-amber-200">Assign Location</span>
          {needsPlacement>0 && <span className="text-xs px-2 rounded-full bg-amber-500/20 text-amber-200">{needsPlacement}</span>}
        </button>
      </div>}
      {/* Client property is not Parts Tracker stock; give it its own action. */}
      {onOpenDocumentBox && <div className="px-2 pt-2">
        <button onClick={onOpenDocumentBox} className="w-full flex items-center gap-2 px-2 py-2.5 rounded-lg border border-indigo-800/70 bg-indigo-950/20 hover:bg-indigo-950/40 text-left">
          <Camera className="w-4 h-4 text-indigo-300 shrink-0"/>
          <span className="flex-1 text-sm font-semibold text-indigo-200">Document Box</span>
        </button>
      </div>}
      {/* Put Away shortcut */}
      {putAwayCount > 0 && onOpenPutAway && (
        <div className="px-2 pt-2 pb-1">
          <button onClick={onOpenPutAway}
            className="w-full flex items-center gap-2 px-2 py-2 rounded-lg bg-green-950/20 border border-green-800/30 hover:bg-green-950/30 transition-colors text-left">
            <PackageOpen className="w-4 h-4 text-green-400 shrink-0" />
            <span className="flex-1 text-sm font-medium text-green-300">Put Away</span>
            <span className="text-xs px-1.5 py-0.5 rounded-full bg-green-600/20 text-green-400">{putAwayCount}</span>
          </button>
        </div>
      )}

      {/* Favorites */}
      {favLocs.length > 0 && (
        <div className="px-2 pt-2 pb-1">
          <div className="flex items-center gap-1 text-[9px] text-gray-500 uppercase tracking-widest font-semibold px-1 mb-1">
            <Star className="w-2.5 h-2.5 text-yellow-500 fill-yellow-500" /> Favorites
          </div>
          <div className="space-y-0.5">
            {favLocs.map(loc => {
              const tc = getLocationTypeConfig(loc.location_type);
              const TI = tc.icon;
              const isSelected = selectedLocationId === loc.id;
              return (
                <button key={loc.id} onClick={() => onSelectLocation(loc.id)}
                  className={cn("w-full flex items-center gap-2 px-2 py-1.5 rounded text-sm transition-colors text-left",
                    isSelected ? "bg-red-950/40 text-red-400" : "hover:bg-gray-800/50 text-gray-300")}>
                  <TI className="w-3.5 h-3.5 shrink-0" style={{ color: loc.color || tc.color }} />
                  <span className="flex-1 min-w-0 break-words line-clamp-2 leading-snug" title={buildLocationPathString(loc.id, locations)}>{shopStorageName(loc.location_area)}</span>
                  <span className="text-[10px] text-gray-500">{locationPartCounts[loc.id] || 0}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Recent */}
      {recentLocs.length > 0 && (
        <div className="px-2 pt-1 pb-1">
          <div className="flex items-center gap-1 text-[9px] text-gray-500 uppercase tracking-widest font-semibold px-1 mb-1">
            <Clock className="w-2.5 h-2.5" /> Recent
          </div>
          <div className="space-y-0.5">
            {recentLocs.map(loc => {
              const tc = getLocationTypeConfig(loc.location_type);
              const TI = tc.icon;
              const isSelected = selectedLocationId === loc.id;
              return (
                <button key={loc.id} onClick={() => onSelectLocation(loc.id)}
                  className={cn("w-full flex items-center gap-2 px-2 py-1.5 rounded text-sm transition-colors text-left",
                    isSelected ? "bg-red-950/40 text-red-400" : "hover:bg-gray-800/50 text-gray-300")}>
                  <TI className="w-3.5 h-3.5 shrink-0" style={{ color: loc.color || tc.color }} />
                  <span className="flex-1 min-w-0 break-words line-clamp-2 leading-snug" title={buildLocationPathString(loc.id, locations)}>{shopStorageName(loc.location_area)}</span>
                  <span className="text-[10px] text-gray-500">{locationPartCounts[loc.id] || 0}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Divider */}
      <div className="border-t border-gray-800 mx-2 my-1" />

      {/* Browse tree */}
      <div className="flex-1 overflow-y-auto px-1 pb-2">
        <div className="text-[9px] text-gray-500 uppercase tracking-widest font-semibold px-2 py-1">Browse</div>
        <div className="relative px-1 pb-1.5">
          <Search className="absolute left-3 top-1/2 -translate-y-[60%] w-3.5 h-3.5 text-gray-500" />
          <input value={locQuery} onChange={(e) => setLocQuery(e.target.value)} placeholder="Search locations or paths"
            className="w-full h-8 pl-7 pr-7 rounded-md bg-gray-900/60 border border-gray-700 text-xs text-white placeholder:text-gray-500 focus:outline-none focus:border-red-700" />
          {locQuery && <button onClick={() => setLocQuery('')} aria-label="Clear location search" className="absolute right-3 top-1/2 -translate-y-[60%] text-gray-500 hover:text-white"><X className="w-3.5 h-3.5" /></button>}
        </div>
        {locQuery.trim() ? (
          <LocationSearchResults query={locQuery} locations={locations} selectedLocationId={selectedLocationId}
            onSelect={(id) => { onSelectLocation(id); setLocQuery(''); }} />
        ) : <>
        {(showEmptyLocations || unassignedCount > 0) && (
          <div className={cn("flex items-center gap-1.5 px-2 py-1.5 cursor-pointer hover:bg-gray-800/50 text-sm",
            selectedLocationId === 'unassigned' ? "text-yellow-400 bg-yellow-950/20" : "text-gray-300", unassignedCount === 0 && "opacity-50")}
            onClick={() => onSelectLocation('unassigned')}>
            <div className="w-3.5" />
            <MapPin className="w-3.5 h-3.5 text-yellow-500" />
            <span className="flex-1">No Location Set</span>
            {unassignedCount > 0 && <span className="text-[10px] px-1.5 rounded-full bg-yellow-900/50 text-yellow-300">{unassignedCount}</span>}
          </div>
        )}
        {rootLocations.map(loc => renderNode(loc, 0))}
        </>}
      </div>

      {/* Footer */}
      <div className="p-2 border-t border-gray-800">
        <label className="flex items-center gap-2 text-[10px] text-gray-500 cursor-pointer hover:text-gray-300">
          <input type="checkbox" checked={showEmptyLocations} onChange={(e) => onToggleEmpty(e.target.checked)} className="rounded border-gray-700 bg-gray-900 text-red-600 focus:ring-red-600 w-3 h-3" />
          Show empty
        </label>
      </div>
    </div>
  );
}
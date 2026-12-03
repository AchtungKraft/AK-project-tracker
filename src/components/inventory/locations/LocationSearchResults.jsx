import { cn } from "@/lib/utils";
import { getLocationTypeConfig, buildLocationPathString } from "../locationTypeConfig";
import { shopStorageName } from "../shopStorageNames";

/** Sidebar search: matches a location's name or its full path; shows the path so same-named shelves are clear. */
export default function LocationSearchResults({ query, locations, selectedLocationId, onSelect }) {
  const term = query.trim().toLowerCase();
  const matches = locations
    .filter((l) => l.active !== false && l.location_area !== 'UNASSIGNED_SYSTEM')
    .map((l) => ({ l, path: buildLocationPathString(l.id, locations) || l.location_area || '' }))
    .filter(({ l, path }) => `${l.location_area || ''} ${l.short_code || ''} ${path}`.toLowerCase().includes(term))
    .sort((a, b) => a.path.localeCompare(b.path))
    .slice(0, 60);
  if (!matches.length) return <p className="px-3 py-3 text-xs text-gray-500">No locations match.</p>;
  return (
    <div className="space-y-0.5">
      {matches.map(({ l, path }) => {
        const tc = getLocationTypeConfig(l.location_type); const TI = tc.icon;
        return (
          <button key={l.id} onClick={() => onSelect(l.id)} title={path}
            className={cn("w-full flex items-start gap-2 px-2 py-1.5 rounded text-left transition-colors",
              selectedLocationId === l.id ? "bg-red-950/40 text-red-300" : "hover:bg-gray-800/50 text-gray-200")}>
            <TI className="w-3.5 h-3.5 shrink-0 mt-0.5" style={{ color: l.color || tc.color }} />
            <span className="min-w-0">
              <span className="block text-sm break-words">{shopStorageName(l.location_area)}</span>
              {l.parent_id && <span className="block text-[10px] text-gray-500 break-words">{path}</span>}
            </span>
          </button>
        );
      })}
    </div>
  );
}
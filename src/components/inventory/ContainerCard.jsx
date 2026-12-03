import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ArrowRightLeft, Printer, ChevronRight, Home, StickyNote } from "lucide-react";
import { cn } from "@/lib/utils";
import { getContainerTypeConfig } from "./containerTypeConfig";
import ToteLabelPrintButton from "./labels/ToteLabelPrintButton";

export default function ContainerCard({
  container, itemCount, location, homeLocation, project, locations = [],
  onMove, onSelect, onReturnHome, compact = false,
  isSelected = false, isFlashing = false,
  category = null, clientName = null, counts = null,
}) {
  const tc = getContainerTypeConfig(container.container_type);
  const TypeIcon = tc.icon;
  const displayColor = container.color || tc.color;
  const isAwayFromHome = homeLocation && container.location_id !== container.home_location_id;
  // Stock-only itemCount cannot describe photographed client property. Never label
  // a box "Empty" solely because it has no Part / InventoryItem records.
  const noStockParts = itemCount === 0;


  return (
    <div
      onClick={() => onSelect?.(container)}
      role="button" tabIndex={0}
      aria-label={`Open box ${container.name || container.short_code}`}
      onKeyDown={e=>{if(e.target===e.currentTarget && (e.key==='Enter'||e.key===' ')){e.preventDefault();onSelect?.(container);}}}
      className={cn(
        "flex items-center gap-3 rounded-lg border transition-all cursor-pointer group",
        isSelected
          ? (compact ? "p-2 bg-indigo-950/25 border-indigo-700/50 ring-1 ring-indigo-800/30" : "p-3 bg-indigo-950/25 border-indigo-700/50 ring-1 ring-indigo-800/30")
          : (compact ? "p-2 bg-gray-800/30 border-gray-800 hover:border-indigo-800/50" : "p-3 bg-gray-900/40 border-gray-800 hover:border-indigo-700/50"),
        isFlashing && "animate-storage-flash"
      )}
    >
      {/* Photo or Icon */}
      {container.photo ? (
        <img
          src={container.photo}
          alt={container.name}
          className={cn("rounded-lg object-cover border border-gray-700 shrink-0", compact ? "w-8 h-8" : "w-12 h-12")}
          loading="lazy"
        />
      ) : (
        <div
          className={cn("rounded-lg flex items-center justify-center shrink-0", compact ? "w-8 h-8" : "w-12 h-12")}
          style={{ backgroundColor: displayColor + '15' }}
        >
          <TypeIcon className={cn(compact ? "w-4 h-4" : "w-6 h-6")} style={{ color: displayColor }} />
        </div>
      )}

      {/* Info */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <span className={cn(
            "font-semibold text-white truncate group-hover:text-indigo-300 transition-colors",
            compact ? "text-xs" : "text-sm"
          )}>
            {container.name}
          </span>
        </div>
        <div className="flex items-center gap-1.5 mt-0.5">
          {container.short_code && (
            <span className={cn("font-mono font-bold", compact ? "text-[10px] text-gray-400" : "text-xs text-gray-300")}>
              {container.short_code}
            </span>
          )}
          <Badge variant="outline" className="text-[9px] py-0 px-1.5 h-4" style={{ borderColor: displayColor + '50', color: displayColor }}>
            {tc.label}
          </Badge>
        </div>
        {category && (
          <div className="flex items-center gap-1.5 mt-0.5 min-w-0">
            <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: category.color }} aria-hidden />
            <span className="text-[11px] text-gray-300 truncate">{category.name}</span>
          </div>
        )}
        {(clientName || project) && (
          <div className="text-[11px] mt-0.5 truncate">
            {clientName && <span className="text-emerald-300">{clientName}</span>}
            {clientName && project && <span className="text-gray-600"> · </span>}
            {project && <span className="text-blue-400">{project.name}</span>}
          </div>
        )}
        <div className="flex items-center gap-2 text-[10px] text-gray-500 mt-0.5 flex-wrap">
          {counts ? <>
            <span>{counts.entries} item{counts.entries !== 1 ? 's' : ''}</span>
            <span>· {counts.photos} photo{counts.photos !== 1 ? 's' : ''}</span>
          </> : !noStockParts ? null : <span className="text-gray-400">View stored contents</span>}
          {!noStockParts && <span>{counts ? '· ' : ''}{itemCount} stock part{itemCount !== 1 ? 's' : ''}</span>}
          {isAwayFromHome && (
            <span className="text-amber-400 flex items-center gap-0.5">
              · <Home className="w-2.5 h-2.5" /> away
            </span>
          )}
          {container.notes && (
            <span className="text-yellow-500 flex items-center gap-0.5">
              · <StickyNote className="w-2.5 h-2.5" />
            </span>
          )}
        </div>
      </div>

      {/* Actions — always visible on mobile, hover on desktop */}
      <div className="flex items-center gap-1 shrink-0">
        {isAwayFromHome && onReturnHome && (
          <Button
            size="icon" variant="ghost"
            onClick={(e) => { e.stopPropagation(); onReturnHome(container); }}
            className="h-8 w-8 text-amber-500 hover:text-amber-300 hover:bg-amber-950/30"
            title="Return Home"
          >
            <Home className="w-4 h-4" />
          </Button>
        )}
        {onMove && (
          <Button
            size="icon" variant="ghost"
            onClick={(e) => { e.stopPropagation(); onMove(container); }}
            className="h-8 w-8 text-gray-500 hover:text-white"
            title="Move"
          >
            <ArrowRightLeft className="w-4 h-4" />
          </Button>
        )}
        <ToteLabelPrintButton container={container} locations={locations} className="h-8 w-8 text-gray-500 hover:text-white" />
        <ChevronRight className="w-4 h-4 text-gray-600" />
      </div>
    </div>
  );
}
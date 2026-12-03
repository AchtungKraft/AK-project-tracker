import { Button } from "@/components/ui/button";
import { Pencil, FolderPlus, Printer, Plus, Star, ArrowRightLeft, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";

/** Location actions. Edit / sublocation go through the E.6 storageLocations service. */
export default function LocationHeaderActions({ location, isFavorite, canMoveStock, onToggleFavorite, onEdit, onAddSublocation, onPrintQR, onCreateContainer, onMoveFromLocation, onRemove }) {
  const btn = "h-8 px-2.5 text-xs gap-1.5";
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {onEdit && <Button size="sm" variant="outline" className={btn} onClick={() => onEdit(location)}><Pencil className="w-3.5 h-3.5" />Edit Location</Button>}
      {onAddSublocation && <Button size="sm" variant="outline" className={btn} onClick={() => onAddSublocation(location)}><FolderPlus className="w-3.5 h-3.5" />Add Sublocation</Button>}
      {onPrintQR && <Button size="sm" variant="outline" className={btn} onClick={() => onPrintQR(location)}><Printer className="w-3.5 h-3.5" />Print QR Sticker</Button>}
      {onCreateContainer && <Button size="sm" variant="outline" className={btn} onClick={() => onCreateContainer(location.id)}><Plus className="w-3.5 h-3.5" />Add Container</Button>}
      {onMoveFromLocation && canMoveStock && <Button size="sm" variant="outline" className={btn} onClick={() => onMoveFromLocation(location.id)}><ArrowRightLeft className="w-3.5 h-3.5" />Move Stock</Button>}
      {onRemove && !location.system_key && <Button size="sm" variant="outline" className={cn(btn, "text-red-300")} onClick={() => onRemove(location)}><Trash2 className="w-3.5 h-3.5" />Remove Location</Button>}
      {onToggleFavorite && (
        <Button size="sm" variant="ghost" onClick={() => onToggleFavorite(location.id)} title={isFavorite ? 'Remove favorite' : 'Add favorite'}
          className={cn("h-8 w-8 p-0", isFavorite ? "text-yellow-500" : "text-gray-500")}>
          <Star className={cn("w-4 h-4", isFavorite && "fill-yellow-500")} />
        </Button>
      )}
    </div>
  );
}
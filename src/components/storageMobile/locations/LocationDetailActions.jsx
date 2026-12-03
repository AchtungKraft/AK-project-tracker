import { FolderPlus, Pencil, Printer, ScanLine, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Location detail actions. Location management is open to all AK staff. System locations only print. */
export default function LocationDetailActions({ system, onPutAway, onPrint, onEdit, onAddChild, onRemove }) {
  if (system) {
    return <Button variant="outline" onClick={onPrint} className="w-full h-12 gap-2"><Printer className="w-4 h-4" /> Print Sticker</Button>;
  }
  return (
    <div className="space-y-2">
      <Button onClick={onPutAway} className="w-full h-14 text-base gap-2"><ScanLine className="w-5 h-5" /> Put Away Totes</Button>
      <div className="grid grid-cols-2 gap-2">
        <Button variant="outline" onClick={onPrint} className="h-12 gap-2"><Printer className="w-4 h-4" /> Print Sticker</Button>
        <Button variant="outline" onClick={onEdit} className="h-12 gap-2"><Pencil className="w-4 h-4" /> Edit</Button>
        <Button variant="outline" onClick={onAddChild} className="h-12 gap-2"><FolderPlus className="w-4 h-4" /> Add Sublocation</Button>
        <Button variant="outline" onClick={onRemove} className="h-12 gap-2 text-red-300"><Trash2 className="w-4 h-4" /> Remove Location</Button>
      </div>
    </div>
  );
}
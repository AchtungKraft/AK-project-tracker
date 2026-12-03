import { Archive, FolderPlus, Pencil, Printer, ScanLine } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Location detail actions. Location management is open to all AK staff. */
export default function LocationDetailActions({ onPutAway, onPrint, onEdit, onAddChild, onArchive }) {
  return (
    <div className="space-y-2">
      <Button onClick={onPutAway} className="w-full h-14 text-base gap-2"><ScanLine className="w-5 h-5" /> Put Away Totes</Button>
      <div className="grid grid-cols-2 gap-2">
        <Button variant="outline" onClick={onPrint} className="h-12 gap-2"><Printer className="w-4 h-4" /> Print Sticker</Button>
        <Button variant="outline" onClick={onEdit} className="h-12 gap-2"><Pencil className="w-4 h-4" /> Edit</Button>
        <Button variant="outline" onClick={onAddChild} className="h-12 gap-2"><FolderPlus className="w-4 h-4" /> Add Sublocation</Button>
        <Button variant="outline" onClick={onArchive} className="h-12 gap-2"><Archive className="w-4 h-4" /> Archive</Button>
      </div>
    </div>
  );
}
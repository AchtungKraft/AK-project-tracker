import { CheckCircle2, FolderPlus, Printer, ScanLine } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Shown once right after a location is created: the next steps people usually take. */
export default function LocationCreatedCard({ name, onPrint, onAddChild, onPutAway, onDone }) {
  return (
    <div className="rounded-xl border border-emerald-700/60 bg-emerald-950/40 p-3 space-y-3">
      <p className="flex items-center gap-2 text-sm text-emerald-200"><CheckCircle2 className="w-4 h-4 shrink-0" /> Created {name}. Its QR identity is permanent.</p>
      <div className="grid grid-cols-2 gap-2">
        <Button onClick={onPrint} className="h-11 gap-2"><Printer className="w-4 h-4" /> Print QR Sticker</Button>
        <Button variant="outline" onClick={onAddChild} className="h-11 gap-2"><FolderPlus className="w-4 h-4" /> Add Sublocation</Button>
        <Button variant="outline" onClick={onPutAway} className="h-11 gap-2"><ScanLine className="w-4 h-4" /> Put Away Tote</Button>
        <Button variant="outline" onClick={onDone} className="h-11">Done</Button>
      </div>
    </div>
  );
}
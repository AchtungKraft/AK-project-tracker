import { Link } from "react-router-dom";
import { Plus, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Desktop Parts Tracker → Locations: routine location management without Admin Config. */
export default function LocationManageBar({ onNewLocation }) {
  return (
    <div className="shrink-0 border-b border-gray-800 p-2 space-y-1.5">
      <p className="px-1 text-[10px] font-semibold uppercase tracking-widest text-gray-400">Manage Locations</p>
      <div className="flex gap-1.5">
        <Button size="sm" onClick={onNewLocation} className="flex-1 gap-1"><Plus className="w-3.5 h-3.5" /> New Location</Button>
        <Button size="sm" variant="outline" asChild className="gap-1" title="Select locations and print QR stickers">
          <Link to="/storage/locations?select=1"><Printer className="w-3.5 h-3.5" /> Print QR</Link>
        </Button>
      </div>
    </div>
  );
}
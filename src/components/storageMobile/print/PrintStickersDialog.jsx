import { useState } from "react";
import { Printer, MapPin } from "lucide-react";
import { Link } from "react-router-dom";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useIsAdmin } from "@/lib/clientAccounts";
import NewStickersPanel from "./NewStickersPanel";
import ReprintStickerPanel from "./ReprintStickerPanel";
import TotePrintStudio from "./TotePrintStudio";
import { cn } from "@/lib/utils";

/** Storage Mobile sticker printing. With `tote`, opens straight to that tote's sticker. */
export default function PrintStickersDialog({ tote, onClose, initialMode = 'new', restore = false }) {
  const isAdmin = useIsAdmin();
  const [mode, setMode] = useState(initialMode);
  const tab = (m, label) => (
    <button type="button" onClick={() => setMode(m)}
      className={cn("flex-1 rounded-lg py-2.5 text-sm font-semibold", mode === m ? "bg-red-600 text-white" : "text-gray-300")}>{label}</button>
  );
  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="bg-gray-900 border-gray-700 text-white w-[calc(100vw-16px)] max-w-lg max-h-[92dvh] flex flex-col overflow-hidden p-4">
        <DialogHeader><DialogTitle className="flex gap-2 items-center"><Printer className="w-5 h-5" /> {tote ? 'Print Label' : 'Print Stickers'}</DialogTitle></DialogHeader>
        <div className="overflow-y-auto flex-1 min-h-0 space-y-3 pr-1">
          {tote ? <TotePrintStudio tote={tote} returnTo={`/storage/tote?id=${tote.id}&do=print`} /> : <>
            <div className="flex gap-1 rounded-xl border border-gray-800 bg-gray-950 p-1">
              {tab('new', 'New Totes')}{tab('reprint', 'Reprint Tote')}{tab('location', 'Locations')}
            </div>
            {mode === 'location' ? (
              <div className="space-y-3 text-sm text-gray-300">
                <p>Location stickers are black-and-white with a STORAGE LOCATION band, six per US Letter page (4 × 3.3 in), so they never look like a tote sticker. Printing never creates or changes a location.</p>
                <Link to="/storage/locations?select=1" className="flex h-12 items-center justify-center gap-2 rounded-md bg-red-600 font-semibold text-white">
                  <MapPin className="w-4 h-4" /> Choose locations to print
                </Link>
              </div>
            ) : mode === 'reprint' ? <ReprintStickerPanel />
              : isAdmin ? <NewStickersPanel restore={restore} />
              : <p className="text-sm text-amber-300">Reserving new sticker numbers needs an admin account. You can still reprint existing tote stickers.</p>}
          </>}
          <p className="text-[11px] text-gray-500">Tote stickers: US Letter sheets, three 8 × 3.25 in stickers per page, using your phone's print menu (AirPrint). Set scale to 100% if your printer offers it.</p>
        </div>
      </DialogContent>
    </Dialog>
  );
}
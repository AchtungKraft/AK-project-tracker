import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import StorageGate from "@/components/storageMobile/StorageGate";
import StorageHomeActions from "@/components/storageMobile/StorageHomeActions";
import RecentTotes from "@/components/storageMobile/RecentTotes";
import UnassignedShortcut from "@/components/storageMobile/locations/UnassignedShortcut";
import useLocationTree from "@/components/storageMobile/locations/useLocationTree";
import ToteScanner from "@/components/storageMobile/ToteScanner";
import PrintStickersDialog from "@/components/storageMobile/print/PrintStickersDialog";

/** Storage Mobile home: scan, find, capture, move. Loads only the user's recent totes. */
export default function StorageMobile() {
  const [scan, setScan] = useState(null); // null = closed, { act }
  const [params, setParams] = useSearchParams();
  const { data: locations = [] } = useLocationTree();
  // ?print=new|reprint reopens the sticker dialog when returning from the print page.
  const [printing, setPrinting] = useState(() => params.get('print'));
  const closePrint = () => {
    setPrinting(null);
    if (params.get('print')) { const next = new URLSearchParams(params); next.delete('print'); setParams(next, { replace: true }); }
  };
  return (
    <StorageGate>
      <div className="mx-auto w-full max-w-xl space-y-5 pb-4">
        <div className="flex items-end justify-between">
          <h1 className="text-2xl font-bold text-white">Storage</h1>
          <Link to="/partstracker?tab=locations" className="text-xs text-gray-400 underline-offset-2 hover:underline">Full Locations</Link>
        </div>
        <StorageHomeActions onScan={(act) => setScan({ act })} onPrint={() => setPrinting('new')} />
        <UnassignedShortcut locations={locations} />
        <RecentTotes />
      </div>
      {scan && <ToteScanner act={scan.act} onClose={() => setScan(null)} />}
      {printing && <PrintStickersDialog initialMode={printing === 'reprint' ? 'reprint' : 'new'} restore={!!params.get('print')} onClose={closePrint} />}
    </StorageGate>
  );
}
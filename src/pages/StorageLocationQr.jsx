import { Navigate, useParams } from "react-router-dom";
import StorageGate from "@/components/storageMobile/StorageGate";
import { locationUrl } from "@/lib/storageLocationsApi";

/** Target of location QR stickers (/sl/{location id}): login first, then the location detail. */
export default function StorageLocationQr() {
  const { id } = useParams();
  return <StorageGate><Navigate to={locationUrl(id)} replace /></StorageGate>;
}
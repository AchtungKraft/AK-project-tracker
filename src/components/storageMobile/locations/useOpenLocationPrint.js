import { useNavigate } from "react-router-dom";
import { savePrintJob } from "@/lib/mobileLabelPrint";
import { toLocationLabels } from "@/lib/locationStickerPdf";

/** Opens the shared print page with location stickers. Printing never creates or changes records. */
export default function useOpenLocationPrint(returnTo) {
  const navigate = useNavigate();
  return (selected, allLocations) => {
    savePrintJob({ kind: 'location', title: selected.length === 1 ? 'Location Sticker' : 'Location Stickers', returnTo, labels: toLocationLabels(selected, allLocations) });
    navigate('/storage/print');
  };
}
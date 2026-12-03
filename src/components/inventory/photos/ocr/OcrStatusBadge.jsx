import { Loader2, ScanText } from "lucide-react";
import { cn } from "@/lib/utils";
import { OCR_LABEL, ocrBusy } from "@/lib/photoOcrApi";

const TONE = {
  pending: 'bg-amber-600/90', processing: 'bg-sky-600/90', complete: 'bg-emerald-600/90',
  no_text: 'bg-gray-600/90', failed: 'bg-red-600/90',
};

/** Small text-recognition marker for photo tiles and rows. Nothing is shown when not requested. */
export default function OcrStatusBadge({ status, className }) {
  if (!status || status === 'not_requested') return null;
  return (
    <span className={cn("inline-flex items-center gap-0.5 rounded px-1 py-0.5 text-[10px] font-semibold text-white", TONE[status], className)}
      title={`Text: ${OCR_LABEL[status]}`} aria-label={`Text recognition: ${OCR_LABEL[status]}`}>
      {ocrBusy(status) ? <Loader2 className="w-3 h-3 animate-spin" /> : <ScanText className="w-3 h-3" />}
      {status === 'failed' ? '!' : null}
    </span>
  );
}
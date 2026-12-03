import { AlertTriangle, CheckCircle2, Loader2, ScanText, X } from "lucide-react";
import { cn } from "@/lib/utils";

const LABELS = { pending: 'Ready', uploading: 'Uploading', uploaded: 'Uploaded', saving: 'Saving', saved: 'Saved', failed: 'Failed' };

export default function CaptureThumb({ item, onRemove, onToggleOcr, disabled }) {
  const busy = ['uploading', 'saving'].includes(item.status);
  const removable = !disabled && ['pending', 'failed', 'uploaded'].includes(item.status);
  return (
    <div className={cn("relative w-24 h-24 shrink-0 rounded-lg overflow-hidden border bg-gray-900", item.ocr ? "border-sky-500 ring-1 ring-sky-500" : "border-gray-700")}>
      <img src={item.preview} alt="" className="w-full h-full object-cover" />
      {onToggleOcr && (
        <button type="button" onClick={() => onToggleOcr(item.key)} disabled={!removable}
          aria-pressed={!!item.ocr} aria-label={item.ocr ? 'Text will be read from this photo. Tap to unflag.' : 'Read text from this photo'}
          className={cn("absolute top-1 left-1 w-8 h-8 rounded-full flex items-center justify-center",
            item.ocr ? "bg-sky-600 text-white" : "bg-black/75 text-gray-200")}>
          <ScanText className="w-4 h-4" />
        </button>
      )}
      {removable && (
        <button type="button" onClick={() => onRemove(item.key)} aria-label="Remove photo"
          className="absolute top-1 right-1 w-7 h-7 rounded-full bg-black/75 text-white flex items-center justify-center">
          <X className="w-4 h-4" />
        </button>
      )}
      <div className={`absolute bottom-0 inset-x-0 px-1.5 py-0.5 text-[10px] font-medium flex items-center gap-1 ${item.status === 'failed' ? 'bg-red-700/90 text-white' : item.status === 'saved' ? 'bg-green-700/90 text-white' : 'bg-black/70 text-gray-200'}`}
        title={item.error || ''}>
        {busy && <Loader2 className="w-3 h-3 animate-spin" />}
        {item.status === 'saved' && <CheckCircle2 className="w-3 h-3" />}
        {item.status === 'failed' && <AlertTriangle className="w-3 h-3" />}
        {LABELS[item.status]}
      </div>
    </div>
  );
}
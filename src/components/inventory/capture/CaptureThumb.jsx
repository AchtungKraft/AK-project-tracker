import { AlertTriangle, CheckCircle2, ImageOff, Loader2, RotateCw, ScanText, X } from "lucide-react";
import { cn } from "@/lib/utils";

const LABELS = { processing: 'Processing', pending: 'Queued', uploading: 'Uploading', uploaded: 'Ready', saving: 'Saving', saved: 'Saved', failed: 'Failed · Retry' };

/** One queued photo. Shows only the small preview (never the full-size original) to keep memory low. */
export default function CaptureThumb({ item, onRemove, onToggleOcr, onRetry, disabled }) {
  const busy = ['processing', 'uploading', 'saving'].includes(item.status);
  const editable = !disabled && !['saving', 'saved'].includes(item.status);
  const canRetry = !disabled && item.status === 'failed' && onRetry;
  return (
    <div className={cn("relative w-24 h-24 shrink-0 rounded-lg overflow-hidden border bg-gray-900", item.ocr ? "border-sky-500 ring-1 ring-sky-500" : "border-gray-700")}>
      {item.preview ? <img src={item.preview} alt="" className="w-full h-full object-cover" />
        : (
          <div className="w-full h-full flex items-center justify-center text-gray-500">
            {item.status === 'processing' ? <Loader2 className="w-6 h-6 animate-spin" /> : <ImageOff className="w-6 h-6" />}
          </div>
        )}
      {onToggleOcr && (
        <button type="button" onClick={() => onToggleOcr(item.key)} disabled={!editable}
          aria-pressed={!!item.ocr} aria-label={item.ocr ? 'Text will be read from this photo. Tap to unflag.' : 'Read text from this photo'}
          className={cn("absolute top-1 left-1 w-8 h-8 rounded-full flex items-center justify-center",
            item.ocr ? "bg-sky-600 text-white" : "bg-black/75 text-gray-200")}>
          <ScanText className="w-4 h-4" />
        </button>
      )}
      {editable && (
        <button type="button" onClick={() => onRemove(item.key)} aria-label="Remove photo"
          className="absolute top-1 right-1 w-7 h-7 rounded-full bg-black/75 text-white flex items-center justify-center">
          <X className="w-4 h-4" />
        </button>
      )}
      <button type="button" disabled={!canRetry} onClick={() => onRetry(item.key)} title={item.error || ''}
        aria-label={canRetry ? `Upload failed: ${item.error || 'unknown error'}. Tap to retry.` : LABELS[item.status]}
        className={`absolute bottom-0 inset-x-0 px-1.5 py-0.5 text-[10px] font-medium flex items-center gap-1 text-left ${item.status === 'failed' ? 'bg-red-700/90 text-white' : item.status === 'saved' ? 'bg-green-700/90 text-white' : 'bg-black/70 text-gray-200'}`}>
        {busy && <Loader2 className="w-3 h-3 animate-spin" />}
        {item.status === 'saved' && <CheckCircle2 className="w-3 h-3" />}
        {item.status === 'failed' && (canRetry ? <RotateCw className="w-3 h-3" /> : <AlertTriangle className="w-3 h-3" />)}
        {LABELS[item.status]}
      </button>
    </div>
  );
}
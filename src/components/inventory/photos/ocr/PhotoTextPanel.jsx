import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Copy, Loader2, NotebookPen, Pencil, RotateCcw, ScanText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "@/lib/notify";
import { OCR_LABEL, copyText, ocrBusy, requestPhotoText } from "@/lib/photoOcrApi";
import { useOcrPolling } from "./useOcrPolling";
import IdentifierChips from "./IdentifierChips";
import PhotoTextEditor from "./PhotoTextEditor";
import { appendToItemNotes } from "./appendToItemNotes";

/** Recognized Text section of the photo viewer. */
export default function PhotoTextPanel({ photo }) {
  const qc = useQueryClient();
  const [editing, setEditing] = useState(false);
  const status = photo.ocr_status || 'not_requested';
  useOcrPolling(ocrBusy(status));
  const text = photo.ocr_corrected_text || photo.ocr_text || '';
  const refresh = () => qc.invalidateQueries({ queryKey: ['storagePhotoGrid'] });
  const request = useMutation({
    mutationFn: () => requestPhotoText([photo.id]),
    onSuccess: (r) => { refresh(); toast.success(r.requested ? 'Reading text from this photo…' : 'Already requested'); },
    onError: (e) => toast.error(e.message),
  });
  const notes = useMutation({
    mutationFn: () => appendToItemNotes(photo, text),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['storedPropertyContainer'] }); refresh(); toast.success('Added to item notes'); },
    onError: (e) => toast.error(e.message),
  });
  const retry = status === 'failed' || photo.ocr_stuck === true;
  const canRequest = status === 'not_requested' || retry;

  return (
    <div className="space-y-2 border-t border-white/10 pt-2">
      <div className="flex items-center gap-2">
        <ScanText className="w-4 h-4 text-gray-400" />
        <span className="text-xs font-semibold text-white">Recognized Text</span>
        <span className="text-[11px] text-gray-400">{OCR_LABEL[status]}</span>
        {ocrBusy(status) && <Loader2 className="w-3.5 h-3.5 animate-spin text-gray-400" />}
        {photo.ocr_corrected_text && <span className="text-[10px] text-emerald-300">Edited</span>}
      </div>
      {status === 'failed' && photo.ocr_error && <p className="text-[11px] text-red-300">{photo.ocr_error}</p>}
      {photo.ocr_stuck && <p className="text-[11px] text-amber-300">This request was interrupted. Tap Retry to read it again.</p>}
      {editing ? <PhotoTextEditor photo={photo} onDone={() => setEditing(false)} /> : text && (
        <pre className="whitespace-pre-wrap break-words rounded bg-gray-900/80 p-2 font-mono text-xs text-gray-100">{text}</pre>
      )}
      {!editing && <IdentifierChips identifiers={photo.ocr_identifiers} />}
      {!editing && (
        <div className="flex flex-wrap gap-1.5">
          {canRequest && (
            <Button size="sm" variant="outline" disabled={request.isPending} onClick={() => request.mutate()} className="gap-1.5 border-gray-700">
              {retry ? <RotateCcw className="w-4 h-4" /> : <ScanText className="w-4 h-4" />}{retry ? 'Retry' : 'Extract Text'}
            </Button>
          )}
          {text && <Button size="sm" variant="outline" className="gap-1.5 border-gray-700"
            onClick={() => copyText(text).then(() => toast.success('Text copied')).catch(() => toast.error('Copy failed'))}><Copy className="w-4 h-4" />Copy All</Button>}
          {(status === 'complete' || status === 'no_text') && <Button size="sm" variant="outline" className="gap-1.5 border-gray-700" onClick={() => setEditing(true)}><Pencil className="w-4 h-4" />Correct</Button>}
          {text && photo.group_id && <Button size="sm" variant="outline" disabled={notes.isPending} className="gap-1.5 border-gray-700" onClick={() => notes.mutate()}><NotebookPen className="w-4 h-4" />Add to Notes</Button>}
        </div>
      )}
    </div>
  );
}
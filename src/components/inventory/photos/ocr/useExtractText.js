import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ScanText } from "lucide-react";
import { toast } from "@/lib/notify";
import { requestPhotoText } from "@/lib/photoOcrApi";

/** "Extract Text" selection action: shown for selected photos only. */
export const EXTRACT_ACTION = { key: 'ocr', label: 'Extract Text', icon: ScanText };

/** Sends explicitly selected photos for text recognition (already-read photos are skipped). */
export function useExtractText(onDone) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (ids) => requestPhotoText(ids),
    onSuccess: (r) => {
      qc.invalidateQueries({ queryKey: ['storagePhotoGrid'] });
      const n = r.requested;
      toast.success(n ? `Reading text from ${n} photo${n === 1 ? '' : 's'}…${r.skipped ? ` ${r.skipped} already read or waiting.` : ''}`
        : 'Those photos are already read or waiting.');
      onDone?.();
    },
    onError: (e) => toast.error(e.message),
  });
}
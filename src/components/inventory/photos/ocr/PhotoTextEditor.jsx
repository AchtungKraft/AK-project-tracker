import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/lib/notify";
import { correctPhotoText } from "@/lib/photoOcrApi";

/** Staff correction. The original recognized text is kept separately and never overwritten. */
export default function PhotoTextEditor({ photo, onDone }) {
  const qc = useQueryClient();
  const [value, setValue] = useState(photo.ocr_corrected_text || photo.ocr_text || '');
  const save = useMutation({
    mutationFn: () => correctPhotoText(photo.id, value),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['storagePhotoGrid'] }); toast.success('Correction saved'); onDone(); },
    onError: (e) => toast.error(e.message),
  });
  return (
    <div className="space-y-1.5">
      <Textarea value={value} onChange={(e) => setValue(e.target.value)} rows={4} maxLength={8000}
        className="bg-gray-900 border-gray-700 font-mono text-xs text-white" />
      {photo.ocr_text && <p className="text-[10px] text-gray-500">Original text is kept and stays searchable.</p>}
      <div className="flex gap-1.5">
        <Button size="sm" disabled={save.isPending} onClick={() => save.mutate()}>Save Correction</Button>
        <Button size="sm" variant="outline" className="border-gray-700" onClick={onDone}>Cancel</Button>
      </div>
    </div>
  );
}
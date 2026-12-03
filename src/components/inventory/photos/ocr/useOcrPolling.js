import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";

/** While any shown photo is waiting for text recognition, refresh the photo lists every few seconds. */
export function useOcrPolling(busy) {
  const qc = useQueryClient();
  useEffect(() => {
    if (!busy) return;
    const t = setInterval(() => qc.invalidateQueries({ queryKey: ['storagePhotoGrid'] }), 5000);
    return () => clearInterval(t);
  }, [busy, qc]);
}
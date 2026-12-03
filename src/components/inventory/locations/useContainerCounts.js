import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";

/** Documented item and photo counts per tote (ids only; never loads contents or photo files). */
export default function useContainerCounts(containerIds) {
  const ids = [...new Set(containerIds)].sort();
  return useQuery({
    queryKey: ['storageContainerCounts', ids.join(',')],
    enabled: ids.length > 0,
    staleTime: 30_000,
    queryFn: async () => {
      const res = await base44.functions.invoke('storageMobile', { action: 'container_counts', container_ids: ids });
      if (!res?.data?.success) throw new Error(res?.data?.error || 'Counts unavailable');
      return res.data.counts;
    },
  });
}
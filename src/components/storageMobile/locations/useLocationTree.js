import { useQuery } from "@tanstack/react-query";
import { storageLocations } from "@/lib/storageLocationsApi";

/** Active locations with tote counts (no tote contents or inventory loaded). */
export default function useLocationTree() {
  return useQuery({
    queryKey: ['storageLocationsTree'],
    queryFn: () => storageLocations('tree').then((d) => d.locations || []),
    staleTime: 30_000,
  });
}
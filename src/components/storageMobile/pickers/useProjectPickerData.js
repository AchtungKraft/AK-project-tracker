import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { fetchStorageClients } from "./useStorageClients";
import { buildProjectOptions } from "./projectPickerModel";

/** All projects (active first, older still reachable) with status and client names, cached for 5 minutes. */
export default function useProjectPickerData() {
  return useQuery({
    queryKey: ['storagePickerProjects'],
    queryFn: async () => {
      const [projects, statuses, clients] = await Promise.all([
        base44.entities.Project.list('name', 1000),
        base44.entities.StatusList.filter({ scope: 'Project' }),
        fetchStorageClients().catch(() => []),
      ]);
      return buildProjectOptions(projects, statuses, clients);
    },
    staleTime: 5 * 60_000,
  });
}
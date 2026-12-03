import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";

/** Active client accounts (id + name only) via the existing staff-only storageLabels service. */
export async function fetchStorageClients() {
  const raw = await base44.functions.invoke('storageLabels', { action: 'list_clients' });
  const d = raw?.data || raw;
  if (d?.error || !d?.success) throw new Error(d?.error || 'Unable to load client accounts');
  return d.clients || [];
}

export default function useStorageClients() {
  return useQuery({ queryKey: ['storagePickerClients'], queryFn: fetchStorageClients, staleTime: 5 * 60_000 });
}
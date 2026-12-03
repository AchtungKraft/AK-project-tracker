import { base44 } from "@/api/base44Client";

/** Edit Tote (name, description, sticker category, client/project). Errors carry the server code. */
export async function updateTote(params) {
  let res;
  try {
    res = await base44.functions.invoke('storageLabels', { action: 'update_tote', ...params });
  } catch (e) {
    const data = e?.response?.data;
    throw Object.assign(new Error(data?.error || e?.message || 'Could not save the tote'), { code: data?.code || null, items: data?.inherited || data?.conflicts || null });
  }
  if (res?.data?.error || !res?.data?.success) throw Object.assign(new Error(res?.data?.error || 'Could not save the tote'), { code: res?.data?.code || null, items: res?.data?.inherited || res?.data?.conflicts || null });
  return res.data;
}

// Everything that shows a tote's name, category or owner.
export const TOTE_QUERY_KEYS = ['storageMobileContainer', 'storageContainers', 'storageMobileSearch', 'storageMobileRecent', 'storageContainerCounts'];
import { base44 } from "@/api/base44Client";
import { LOCATION_QUERY_KEYS } from "@/lib/storageLocationsApi";

/** Secured location removal service (preview impact, then remove). Errors carry server details. */
export async function locationRemoval(action, params) {
  let res;
  try {
    res = await base44.functions.invoke('storageLocationRemoval', { action, ...params });
  } catch (e) {
    const data = e?.response?.data;
    const err = new Error(data?.error || e?.message || 'Location removal is unavailable');
    err.preview = data?.preview || null;
    throw err;
  }
  if (res?.data?.error) throw new Error(res.data.error);
  return res.data;
}

/** Everything that shows locations, totes or stock placement. */
export function refreshAfterLocationRemoval(qc) {
  [...LOCATION_QUERY_KEYS, ['inventoryItems'], ['storageContainers'], ['storageMobileRecent'], ['storageMobileSearch'], ['locationRemovalPreview']]
    .forEach((queryKey) => qc.invalidateQueries({ queryKey }));
}
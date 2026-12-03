import { base44 } from "@/api/base44Client";

/** Staff location service (rename, re-parent, create, archive). Errors carry server details. */
export async function storageLocations(action, params = {}) {
  let res;
  try {
    res = await base44.functions.invoke('storageLocations', { action, ...params });
  } catch (e) {
    const data = e?.response?.data;
    const err = new Error(data?.error || e?.message || 'Locations are unavailable');
    err.dependencies = data?.dependencies || null;
    throw err;
  }
  if (res?.data?.error) {
    const err = new Error(res.data.error);
    err.dependencies = res.data.dependencies || null;
    throw err;
  }
  return res.data;
}

export const locationUrl = (id) => `/storage/location?id=${encodeURIComponent(id)}`;

export { locationLabelId } from "@/lib/locationIndex";

/** Query keys refreshed after any location or tote placement change. */
export const LOCATION_QUERY_KEYS = [['storageLocationsTree'], ['storageLocationDetail'], ['storageMobileLocations'], ['locations']];
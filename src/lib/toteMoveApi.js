import { base44 } from "@/api/base44Client";
import { LOCATION_QUERY_KEYS } from "@/lib/storageLocationsApi";

/**
 * Whole-tote placement through the existing canonical move service (transferInventoryBatch,
 * container_move). It records custody/movement history; owner, project, contents and QR stay as-is.
 */
export async function moveToteToLocation({ containerId, locationId, idempotencyKey, label }) {
  let res;
  try {
    res = await base44.functions.invoke('transferInventoryBatch', {
      transfer_type: 'container_move',
      container_id: containerId,
      destination_location_id: locationId,
      idempotency_key: idempotencyKey,
      notes: `Moved ${label}`,
    });
  } catch (e) {
    throw new Error(e?.response?.data?.error || e?.message || 'Move failed');
  }
  if (res?.data?.error) throw new Error(res.data.error);
  return res.data;
}

export function invalidateAfterToteMove(qc, containerId) {
  [['storageContainers'], ['storedPropertyContainer', containerId], ['inventoryTransfers'],
    ['storageMobileRecent'], ['storageMobileSearch'], ...LOCATION_QUERY_KEYS]
    .forEach((queryKey) => qc.invalidateQueries({ queryKey }));
  qc.invalidateQueries({ predicate: (q) => Array.isArray(q.queryKey) && q.queryKey[0] === 'inventoryItems' });
}
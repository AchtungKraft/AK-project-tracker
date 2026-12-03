import { base44 } from "@/api/base44Client";

/**
 * Relocate one whole inventory record (all on-hand units, reserved and available) through the
 * canonical move service. Reservations, cost and project links stay on the same record.
 * Reuse the same requestKey when retrying after a network error: the server finishes, never repeats.
 */
export async function relocateInventoryRecord({ inventoryItemId, destinationLocationId, expectedLocationId, requestKey, notes }) {
  let res;
  try {
    res = await base44.functions.invoke('transferInventoryBatch', {
      transfer_type: 'record_relocate',
      inventory_item_id: inventoryItemId,
      destination_location_id: destinationLocationId,
      expected_location_id: expectedLocationId || null,
      request_key: requestKey,
      notes,
    });
  } catch (e) {
    throw new Error(e?.response?.data?.error || e?.message || 'Relocation failed');
  }
  if (!res?.data?.success) throw new Error(res?.data?.error || 'Relocation could not be confirmed');
  return res.data;
}

export const newRelocateKey = () => 'relocate_' + crypto.randomUUID().replace(/-/g, '');

export function invalidateAfterRelocate(qc) {
  qc.invalidateQueries({ predicate: (q) => Array.isArray(q.queryKey) && q.queryKey[0] === 'inventoryItems' });
  ['inventoryTransfers', 'storageLocationsTree', 'storageMobileSearch'].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
}
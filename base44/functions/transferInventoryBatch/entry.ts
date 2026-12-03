import { createClientFromRequest } from 'npm:@base44/sdk@0.8.44';

/**
 * CANONICAL BATCH INVENTORY TRANSFER — Storage Platform V2 Phase 1
 *
 * Accepts a batch of inventory lines to move in ONE user operation.
 * Pre-validates the entire batch before executing any mutations.
 * Each line produces its own InventoryTransfer + AuditLog but shares a batch_id.
 *
 * IDEMPOTENCY: Uses InventoryMutationLog.idempotency_key per line.
 * A repeated batch_id with same lines is idempotent per-line.
 *
 * PARTIAL FAILURE: Since Base44 has no DB transactions, this uses a
 * validate-all-then-execute strategy with per-line error tracking.
 * Each successfully executed line is committed; failures don't roll back
 * prior lines but ARE reported per-line so the caller knows exact state.
 *
 * CONTAINER MOVE: transfer_type='container_move' moves a container itself.
 * Only updates StorageContainer.location_id + syncs contained items' location_id.
 * Does NOT change inventory quantities.
 *
 * RECORD RELOCATE: transfer_type='record_relocate' moves ONE whole InventoryItem record to another
 * physical location (Storage E.7.3). Same record id, on-hand, reserved, cost, restricted commitment,
 * PO/receipt links; nothing is split, merged, released or recreated. Only location_id changes.
 * Recoverable + idempotent per request_key: transfer (pending) + audit are written BEFORE the record
 * moves; the transfer is completed and the mutation log written after. A retry with the same key
 * finishes whatever is missing and never moves or records twice. Also used by location removal.
 */

const isUnassignedLoc = (l) => l?.system_key === 'unassigned' || l?.location_area === 'UNASSIGNED_SYSTEM';
const KEY_RE = /^[A-Za-z0-9_-]{8,160}$/;

async function relocateRecord(base44, user, p, now, startTime) {
  const db = base44.asServiceRole.entities;
  const fail = (error, status, code) => Response.json({ success: false, error, code }, { status });
  const itemId = p.inventory_item_id;
  const destId = p.destination_location_id;
  const key = p.request_key;
  if (!itemId || !destId) return fail('inventory_item_id and destination_location_id are required', 400, 'MISSING_FIELD');
  if (!KEY_RE.test(String(key || ''))) return fail('A valid request_key is required', 400, 'MISSING_KEY');
  const batchId = KEY_RE.test(String(p.batch_id || '')) ? p.batch_id : key;

  const [item] = await db.InventoryItem.filter({ id: itemId });
  if (!item) return fail('Inventory record not found', 404, 'NOT_FOUND');
  let [tf] = await db.InventoryTransfer.filter({ batch_id: batchId, inventory_item_id: itemId });
  if (tf && tf.to_location_id !== destId) return fail('This request was already used for a different destination', 409, 'KEY_REUSED');
  const alreadyMoved = !!tf && item.location_id === destId;
  const fromId = alreadyMoved ? (tf.from_location_id === 'UNASSIGNED' ? null : tf.from_location_id) : (item.location_id || null);

  if (!alreadyMoved) {
    const [dest] = await db.Location.filter({ id: destId });
    if (!dest) return fail('Destination location not found', 404, 'DEST_NOT_FOUND');
    if (dest.active === false || dest.removal_state) return fail('Destination location is removed or no longer active', 409, 'DEST_INACTIVE');
    // Removal-origin requests are only honored while the record really sits at a location being removed.
    let fromRemoval = false;
    if (p.origin === 'location_removal' && item.location_id) {
      const [src] = await db.Location.filter({ id: item.location_id });
      fromRemoval = src?.removal_state === 'removing';
      if (!fromRemoval) return fail('Source location is not being removed', 409, 'SOURCE_MISMATCH');
    }
    if (isUnassignedLoc(dest) && !fromRemoval) return fail('Choose a physical storage location, not Unassigned', 409, 'DEST_NOT_ELIGIBLE');
    if (dest.system_key && !isUnassignedLoc(dest)) return fail('Choose a physical storage location, not Receiving', 409, 'DEST_NOT_ELIGIBLE');
    if ('expected_location_id' in p && (item.location_id || null) !== (p.expected_location_id || null)) {
      return fail('This stock was moved by someone else. Refresh and try again.', 409, 'SOURCE_MISMATCH');
    }
    if (item.location_id === destId) return fail('Stock is already at this location', 409, 'SAME_LOCATION');
    if (item.container_id && !fromRemoval) {
      const [ctr] = await db.StorageContainer.filter({ id: item.container_id });
      if (ctr && ctr.active !== false && ctr.status !== 'archived') return fail('This stock is inside a tote. Move the tote instead.', 409, 'IN_CONTAINER');
    }
  }

  const qty = Number(item.quantity_on_hand) || 0;
  const reserved = Number(item.quantity_reserved) || 0;
  const fromRemoval = p.origin === 'location_removal';
  const note = String(p.notes || '').slice(0, 500) || 'Whole inventory record relocated';
  // 1. History first (pending), so a moved record can never lack its movement history.
  if (!tf) tf = await db.InventoryTransfer.create({
    part_id: item.part_id, inventory_item_id: item.id, from_location_id: fromId || 'UNASSIGNED', to_location_id: destId, qty_moved: qty,
    transfer_type: fromRemoval ? 'admin_correction' : 'inventory_move', transfer_reason: fromRemoval ? 'correction' : 'other', transfer_status: 'pending',
    from_container_id: item.container_id || null, to_container_id: item.container_id || null,
    performed_by: user.id, performed_at: now, batch_id: batchId,
    notes: `${note}. Whole record: quantity ${qty}, reserved ${reserved}; cost, reservations and links unchanged.`,
  });
  const [audit] = await db.InventoryAuditLog.filter({ related_entity_type: 'InventoryTransfer', related_entity_id: tf.id });
  if (!audit) await db.InventoryAuditLog.create({
    part_id: item.part_id, inventory_item_id: item.id, action_type: 'move', qty_before: qty, qty_after: qty, qty_changed: 0,
    from_location_id: fromId, to_location_id: destId, performed_by: user.id, performed_at: now,
    notes: `Whole-record relocation (no stock change, reserved ${reserved} kept)`, related_entity_type: 'InventoryTransfer', related_entity_id: tf.id,
  });
  if (p._test_interrupt === 'after_history' && user.role === 'admin') {
    return Response.json({ success: false, interrupted: true, error: 'Relocation interrupted (test). Retry to finish.', transfer_id: tf.id }, { status: 503 });
  }
  // 2. Move: only location_id changes (partial update, so quantities/reservations are never overwritten).
  if (!alreadyMoved) await db.InventoryItem.update(item.id, { location_id: destId });
  // 3. Complete history.
  if (tf.transfer_status !== 'completed') await db.InventoryTransfer.update(tf.id, { transfer_status: 'completed' });
  const [mlog] = await db.InventoryMutationLog.filter({ idempotency_key: key });
  if (!mlog) await db.InventoryMutationLog.create({
    idempotency_key: key, mutation_type: 'move', part_id: item.part_id, inventory_item_id: item.id,
    from_location_id: fromId, to_location_id: destId, qty, qty_before: qty, qty_after: qty,
    user_id: user.id, result_status: 'success', mutation_record_id: tf.id, execution_time_ms: Date.now() - startTime,
    payload_snapshot: JSON.stringify({ transfer_type: 'record_relocate', whole_record_reassignment: true, quantity_reserved: reserved,
      location_removal_id: p.removal_id || null }),
  });
  const others = await db.InventoryItem.filter({ part_id: item.part_id, location_id: destId });
  return Response.json({
    success: true, idempotent_hit: alreadyMoved, transfer_type: 'record_relocate', transfer_id: tf.id,
    inventory_item_id: item.id, from_location_id: fromId, to_location_id: destId,
    quantity_on_hand: qty, quantity_reserved: reserved, quantity_available: qty - reserved,
    other_records_at_destination: others.filter((o) => o.id !== item.id).length,
  });
}

Deno.serve(async (req) => {
  const startTime = Date.now();
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch(() => null);
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    // Service-role writes must not be callable by external/company project users.
    // The Storage workspace is an internal AK staff workflow; enforce it in backend too.
    if (user.role !== 'admin') {
      const memberships = await base44.asServiceRole.entities.TeamMember.filter({ user_id: user.id });
      const isAkStaff = memberships.some(m => m.active !== false && m.is_achtung_kraft_member === true);
      if (!isAkStaff) return Response.json({ error: 'AK staff authorization required' }, { status: 403 });
    }

    const payload = await req.json();
    const {
      transfer_type,     // 'inventory_move' | 'container_move' | 'put_away' | 'project_stage' | 'return_to_stock' | 'admin_correction'
      source_location_id,
      source_unassigned_only, // shop shortcut: enforce source has no location and no box
      source_container_id,
      destination_location_id,
      destination_container_id,
      container_id,       // for container_move: the container being relocated
      project_id,
      source_receipt_id,
      batch_id,
      idempotency_key,
      notes,
      lines,              // [{inventory_item_id, part_id, qty}] — for inventory moves
    } = payload;

    const now = new Date().toISOString();
    const effectiveBatchId = batch_id || `batch_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const effectiveTransferType = transfer_type || 'inventory_move';

    // ═══════════════════════════════════════
    // CONTAINER MOVE — separate path
    // ═══════════════════════════════════════
    if (effectiveTransferType === 'container_move') {
      if (!container_id) return Response.json({ error: 'container_id required for container_move' }, { status: 400 });
      if (!destination_location_id) return Response.json({ error: 'destination_location_id required' }, { status: 400 });

      // Idempotency check
      const containerMoveKey = idempotency_key || `ctr_move_${container_id}_${destination_location_id}_${Date.now()}`;
      const [existingMutation] = await base44.asServiceRole.entities.InventoryMutationLog.filter({ idempotency_key: containerMoveKey });
      if (existingMutation?.result_status === 'success') {
        return Response.json({ success: true, idempotent_hit: true, batch_id: effectiveBatchId });
      }

      // Validate container
      const [container] = await base44.asServiceRole.entities.StorageContainer.filter({ id: container_id });
      if (!container) return Response.json({ error: 'Container not found' }, { status: 404 });
      if (container.active === false || container.status === 'archived') {
        return Response.json({ error: 'Container is not active' }, { status: 400 });
      }

      const fromLocationId = container.location_id;
      if (fromLocationId === destination_location_id) {
        return Response.json({ error: 'Container is already at this location' }, { status: 400 });
      }

      // Validate destination
      const [destLocation] = await base44.asServiceRole.entities.Location.filter({ id: destination_location_id });
      if (!destLocation) return Response.json({ error: 'Destination location not found' }, { status: 404 });
      if (destLocation.active === false) return Response.json({ error: 'Destination location is no longer active' }, { status: 409 });

      // Execute: update container location
      await base44.asServiceRole.entities.StorageContainer.update(container_id, {
        location_id: destination_location_id,
      });

      // Sync contained items' location_id (Phase 1 backward compatibility)
      const containedItems = await base44.asServiceRole.entities.InventoryItem.filter({ container_id });
      for (const item of containedItems) {
        if (item.location_id !== destination_location_id) {
          await base44.asServiceRole.entities.InventoryItem.update(item.id, { location_id: destination_location_id });
        }
      }

      // Record transfer
      const transfer = await base44.asServiceRole.entities.InventoryTransfer.create({
        part_id: 'CONTAINER_MOVE',
        from_location_id: fromLocationId || 'NONE',
        to_location_id: destination_location_id,
        qty_moved: containedItems.length,
        transfer_type: 'container_move',
        container_id,
        transfer_status: 'completed',
        transfer_reason: 'other',
        performed_by: user.id,
        performed_at: now,
        batch_id: effectiveBatchId,
        project_id: container.project_id || project_id || null,
        notes: notes || `Moved container ${container.short_code || container.name}`,
      });

      // Record audit
      await base44.asServiceRole.entities.InventoryAuditLog.create({
        part_id: 'CONTAINER_MOVE',
        action_type: 'move',
        from_location_id: fromLocationId,
        to_location_id: destination_location_id,
        notes: `Container ${container.short_code || container.name} moved (${containedItems.length} items inside)`,
        performed_by: user.id,
        performed_at: now,
        related_entity_type: 'StorageContainer',
        related_entity_id: container_id,
      });

      // Record mutation log
      await base44.asServiceRole.entities.InventoryMutationLog.create({
        idempotency_key: containerMoveKey,
        mutation_type: 'move',
        part_id: null,
        from_location_id: fromLocationId,
        to_location_id: destination_location_id,
        qty: containedItems.length,
        user_id: user.id,
        result_status: 'success',
        mutation_record_id: transfer.id,
        execution_time_ms: Date.now() - startTime,
        payload_snapshot: JSON.stringify({ transfer_type: 'container_move', container_id, destination_location_id }),
      });

      // StoredProperty is physical custody, not inventory. It follows the container's
      // effective location without creating any Part or InventoryItem mutation.
      // This separate event is best-effort so it can never turn a successful
      // canonical inventory move into a false-failure response on mobile.
      let propertyCustodyRecorded = true;
      let storedPropertyCount = 0;
      try {
        const propertyRecords = await base44.asServiceRole.entities.StoredProperty.filter({ container_id, status: 'in_storage' });
        storedPropertyCount = propertyRecords.length;
        if (storedPropertyCount > 0) {
          const actionKey = `property_container_move_${transfer.id}`;
          const events = await base44.asServiceRole.entities.StorageCustodyEvent.filter({ action_key: actionKey });
          if (!events.length) {
            await base44.asServiceRole.entities.StorageCustodyEvent.create({
              event_type: 'move_container', container_id,
              from_location_id: fromLocationId || null,
              to_location_id: destination_location_id,
              client_account_id: container.client_account_id || null,
              project_id: container.project_id || null,
              performed_by: user.id, performed_at: now,
              action_key: actionKey,
              details: { transfer_id: transfer.id, stored_property_count: storedPropertyCount },
              notes: 'Stored property inherits the container location; no inventory mutation',
            });
          }
        }
      } catch (custodyError) {
        propertyCustodyRecorded = false;
        console.warn('[container_move] Property custody event incomplete:', custodyError?.message || custodyError);
      }

      return Response.json({
        success: true,
        custody_recorded: propertyCustodyRecorded,
        stored_property_count: storedPropertyCount,
        transfer_type: 'container_move',
        batch_id: effectiveBatchId,
        container_id,
        from_location_id: fromLocationId,
        to_location_id: destination_location_id,
        items_synced: containedItems.length,
        transfer_id: transfer.id,
      });
    }

    if (effectiveTransferType === 'record_relocate') return await relocateRecord(base44, user, payload, now, startTime);

    // ═══════════════════════════════════════
    // INVENTORY BATCH MOVE — main path (available quantity only)
    // ═══════════════════════════════════════
    if (!lines || !Array.isArray(lines) || lines.length === 0) {
      return Response.json({ error: 'lines[] required for inventory moves' }, { status: 400 });
    }

    // ─── PHASE 1: PRE-VALIDATION ───
    const errors = [];
    const validated = [];

    // Resolve destination
    let destLocationId = destination_location_id;
    let destContainerId = destination_container_id || null;

    if (destContainerId) {
      const [destContainer] = await base44.asServiceRole.entities.StorageContainer.filter({ id: destContainerId });
      if (!destContainer) return Response.json({ error: 'Destination container not found' }, { status: 404 });
      if (destContainer.active === false || destContainer.status === 'archived') {
        return Response.json({ error: 'Destination container is not active' }, { status: 400 });
      }
      // Container's location is the effective destination
      destLocationId = destContainer.location_id || destLocationId;
    }

    if (!destLocationId) return Response.json({ error: 'destination_location_id required (or destination container must have a location)' }, { status: 400 });

    const [destLocation] = await base44.asServiceRole.entities.Location.filter({ id: destLocationId });
    if (!destLocation) return Response.json({ error: 'Destination location not found' }, { status: 404 });
    if (destLocation.active === false) return Response.json({ error: 'Destination location is no longer active' }, { status: 409 });

    // Validate each line
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const lineKey = `line_${i}`;

      if (!line.inventory_item_id) { errors.push({ index: i, error: 'inventory_item_id required', code: 'MISSING_FIELD' }); continue; }
      if (!line.qty || line.qty <= 0) { errors.push({ index: i, error: 'qty must be positive', code: 'INVALID_QTY' }); continue; }

      const [invItem] = await base44.asServiceRole.entities.InventoryItem.filter({ id: line.inventory_item_id });
      if (!invItem) { errors.push({ index: i, error: 'Inventory item not found', code: 'NOT_FOUND' }); continue; }

      // Validate source matches
      if (source_location_id && invItem.location_id !== source_location_id) {
        errors.push({ index: i, error: 'Item not at source location', code: 'SOURCE_MISMATCH' }); continue;
      }
      // The shop's no-location queue must not accidentally move items that
      // were assigned elsewhere after the technician opened the page.
      if (source_unassigned_only === true && (invItem.location_id || invItem.container_id)) {
        errors.push({ index: i, error: 'Item is no longer unassigned', code: 'SOURCE_MISMATCH' }); continue;
      }
      if (source_container_id && invItem.container_id !== source_container_id) {
        errors.push({ index: i, error: 'Item not in source container', code: 'CONTAINER_MISMATCH' }); continue;
      }

      const available = (invItem.quantity_on_hand || 0) - (invItem.quantity_reserved || 0);
      if (line.qty > available) {
        errors.push({ index: i, error: `Insufficient qty: available=${available}, requested=${line.qty}`, code: 'INSUFFICIENT_QTY' }); continue;
      }

      // Same location+container check — only reject if BOTH location AND container are identical
      const sameLocation = invItem.location_id === destLocationId;
      const sameContainer = (invItem.container_id || null) === destContainerId;
      if (sameLocation && sameContainer) {
        errors.push({ index: i, error: 'Already at destination', code: 'SAME_LOCATION' }); continue;
      }

      validated.push({ index: i, invItem, line });
    }

    // If ALL lines failed validation, return without executing
    if (validated.length === 0 && errors.length > 0) {
      return Response.json({ success: false, batch_id: effectiveBatchId, total: lines.length, executed: 0, failed: errors.length, errors });
    }

    // ─── PHASE 2: EXECUTE ───
    const results = [];
    for (const { index, invItem, line } of validated) {
      const lineIdempotencyKey = `${effectiveBatchId}_line_${index}_${invItem.id}_${line.qty}`;

      // Per-line idempotency
      const [existingLine] = await base44.asServiceRole.entities.InventoryMutationLog.filter({ idempotency_key: lineIdempotencyKey });
      if (existingLine?.result_status === 'success') {
        results.push({ index, idempotent_hit: true, mutation_log_id: existingLine.id });
        continue;
      }

      try {
        const fromLocationId = invItem.location_id;
        const fromContainerId = invItem.container_id || null;

        // Re-check availability right before writing: reserved units can never be transferred.
        const [fresh] = await base44.asServiceRole.entities.InventoryItem.filter({ id: invItem.id });
        const freshAvailable = (fresh?.quantity_on_hand || 0) - (fresh?.quantity_reserved || 0);
        if (!fresh || line.qty > freshAvailable) throw new Error(`Insufficient qty: available=${freshAvailable}, requested=${line.qty}`);
        invItem.quantity_on_hand = fresh.quantity_on_hand;

        // Decrement source
        const newSourceQty = (invItem.quantity_on_hand || 0) - line.qty;
        await base44.asServiceRole.entities.InventoryItem.update(invItem.id, { quantity_on_hand: newSourceQty });

        // Find or create destination InventoryItem
        const destFilter = { part_id: invItem.part_id, location_id: destLocationId };
        if (destContainerId) destFilter.container_id = destContainerId;
        let [destItem] = await base44.asServiceRole.entities.InventoryItem.filter(destFilter);

        // Exact match: same part + same location + same container
        if (destItem && (destItem.container_id || null) === destContainerId) {
          const newDestQty = (destItem.quantity_on_hand || 0) + line.qty;
          await base44.asServiceRole.entities.InventoryItem.update(destItem.id, { quantity_on_hand: newDestQty });
        } else {
          destItem = await base44.asServiceRole.entities.InventoryItem.create({
            part_id: invItem.part_id,
            location_id: destLocationId,
            container_id: destContainerId,
            quantity_on_hand: line.qty,
            quantity_reserved: 0,
            purchase_cost: invItem.purchase_cost || 0,
            received_date: invItem.received_date,
            source_type: 'internal_transfer',
            notes: 'Created by batch transfer',
          });
        }

        // Record transfer
        const transfer = await base44.asServiceRole.entities.InventoryTransfer.create({
          part_id: invItem.part_id,
          inventory_item_id: invItem.id,
          from_location_id: fromLocationId || 'UNASSIGNED',
          to_location_id: destLocationId,
          qty_moved: line.qty,
          transfer_type: effectiveTransferType,
          from_container_id: fromContainerId,
          to_container_id: destContainerId,
          transfer_status: 'completed',
          transfer_reason: effectiveTransferType === 'project_stage' ? 'project_staging' : 'other',
          performed_by: user.id,
          performed_at: now,
          batch_id: effectiveBatchId,
          project_id: project_id || null,
          source_receipt_id: source_receipt_id || null,
          notes: notes || null,
        });

        // Record audit
        await base44.asServiceRole.entities.InventoryAuditLog.create({
          part_id: invItem.part_id,
          inventory_item_id: invItem.id,
          action_type: 'move',
          qty_before: invItem.quantity_on_hand,
          qty_after: newSourceQty,
          qty_changed: line.qty,
          from_location_id: fromLocationId,
          to_location_id: destLocationId,
          notes: notes || `Batch transfer ${line.qty} units`,
          performed_by: user.id,
          performed_at: now,
          related_entity_type: 'InventoryTransfer',
          related_entity_id: transfer.id,
        });

        // Record mutation log
        const mutLog = await base44.asServiceRole.entities.InventoryMutationLog.create({
          idempotency_key: lineIdempotencyKey,
          mutation_type: 'move',
          part_id: invItem.part_id,
          from_location_id: fromLocationId,
          to_location_id: destLocationId,
          qty: line.qty,
          inventory_item_id: invItem.id,
          user_id: user.id,
          result_status: 'success',
          mutation_record_id: transfer.id,
          qty_before: invItem.quantity_on_hand,
          qty_after: newSourceQty,
          execution_time_ms: Date.now() - startTime,
          payload_snapshot: JSON.stringify({ batch_id: effectiveBatchId, line_index: index }),
        });

        results.push({ index, success: true, transfer_id: transfer.id, mutation_log_id: mutLog.id });
      } catch (lineError) {
        errors.push({ index, error: lineError.message || 'Execution error', code: 'EXECUTION_ERROR' });
        // Log failed mutation
        try {
          await base44.asServiceRole.entities.InventoryMutationLog.create({
            idempotency_key: lineIdempotencyKey,
            mutation_type: 'move',
            part_id: invItem.part_id,
            user_id: user.id,
            result_status: 'failed',
            error_message: lineError.message,
            execution_time_ms: Date.now() - startTime,
          });
        } catch (e) { /* log failure is non-blocking */ }
      }
    }

    return Response.json({
      success: errors.length === 0,
      batch_id: effectiveBatchId,
      transfer_type: effectiveTransferType,
      total: lines.length,
      executed: results.length,
      failed: errors.length,
      results,
      errors: errors.length > 0 ? errors : undefined,
    });

  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});
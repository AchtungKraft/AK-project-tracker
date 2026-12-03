import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';

/**
 * Storage E.7.2 — safe location / sublocation removal. AK staff only (same rule as storageLocations).
 *
 * A removal is a physical reassignment only. Nothing is deleted:
 *  - totes move whole through the canonical container move (transferInventoryBatch container_move),
 *    which keeps identity, owner, contents, photos, OCR and writes movement history;
 *  - loose stock records are reassigned whole (same record, quantity, cost, reservations,
 *    restricted commitment, PO/receipt links) with InventoryTransfer + audit + mutation history;
 *  - loose stored property / material instances follow to Unassigned;
 *  - removed locations become inactive with removal_state 'removed' (id + QR never reused).
 *
 * Execution is a recoverable, idempotent multi-step operation journaled in LocationRemoval:
 *  lock (inactive + 'removing' → every destination guard rejects it) → re-parent kept sublocations
 *  → move totes → move loose records → verify nothing still points at the removed locations
 *  → mark removed. A retry resumes the in-progress journal; only records still at a removed
 *  location are processed, so nothing is moved twice.
 *
 * Actions:
 *   preview {location_id, mode}                 server-calculated impact (no writes)
 *   remove  {location_id, mode, confirm: true}  execute or resume
 * mode: 'this_only' (default) | 'with_descendants'
 */
const reply = (o, s = 200) => Response.json(o, { status: s });
const HEX = /^[a-fA-F0-9]{24}$/;
const live = (c) => c && c.active !== false && c.status !== 'archived';
const lower = (s) => String(s || '').trim().toLowerCase();
const isProtected = (l) => !!l?.system_key || l?.location_area === 'UNASSIGNED_SYSTEM';
const MODES = ['this_only', 'with_descendants'];
const BIG = 5000;

function pathText(byId, id) {
  const out = []; const seen = new Set(); let cur = id;
  while (cur && !seen.has(cur) && out.length < 20) { seen.add(cur); const l = byId.get(cur); if (!l) break; out.unshift(l.location_area); cur = l.parent_id; }
  return out.join(' / ');
}

function descendantsOf(all, id) {
  const out = []; const seen = new Set([id]); const queue = [id];
  while (queue.length) {
    const cur = queue.shift();
    for (const l of all) {
      if (l.parent_id === cur && !seen.has(l.id) && l.removal_state !== 'removed') { seen.add(l.id); out.push(l); queue.push(l.id); }
    }
  }
  return out;
}

async function batches(items, fn, size = 5) {
  for (let i = 0; i < items.length; i += size) {
    const res = await Promise.allSettled(items.slice(i, i + size).map(fn));
    const bad = res.find((r) => r.status === 'rejected');
    if (bad) throw bad.reason;
  }
}

/** Plan for the location: removed ids, kept sublocations, conflicts, protection. */
function plan(all, byId, target, mode) {
  const desc = descendantsOf(all, target.id);
  const removed = mode === 'with_descendants' ? [target, ...desc] : [target];
  const removedSet = new Set(removed.map((l) => l.id));
  const newParent = target.parent_id && !removedSet.has(target.parent_id) ? target.parent_id : null;
  const kept = mode === 'this_only' ? all.filter((l) => l.parent_id === target.id && l.removal_state !== 'removed') : [];
  const conflicts = kept.filter((k) => k.active !== false && all.some((s) => s.id !== k.id && !removedSet.has(s.id) && s.active !== false
    && (s.parent_id || null) === newParent && lower(s.location_area) === lower(k.location_area))).map((k) => k.location_area);
  const protectedHits = removed.filter(isProtected).map((l) => (l.system_key === 'unassigned' || l.location_area === 'UNASSIGNED_SYSTEM' ? 'Unassigned' : l.location_area));
  return { desc, removed, removedIds: removed.map((l) => l.id), removedSet, newParent, kept, conflicts, protectedHits };
}

async function impact(db, ids) {
  const q = { $in: ids };
  const [ctrs, items, props, mats, homes] = await Promise.all([
    db.entities.StorageContainer.filter({ location_id: q }, 'name', BIG),
    db.entities.InventoryItem.filter({ location_id: q }, '-updated_date', BIG),
    db.entities.StoredProperty.filter({ location_id: q, status: 'in_storage' }, '-updated_date', BIG),
    db.entities.MaterialInstance.filter({ current_location_id: q }, '-updated_date', BIG),
    db.entities.StorageContainer.filter({ home_location_id: q }, 'name', BIG),
  ]);
  const totes = ctrs.filter(live);
  const toteIds = new Set(totes.map((c) => c.id));
  const inTotes = items.filter((i) => i.container_id && toteIds.has(i.container_id));
  const loose = items.filter((i) => !(i.container_id && toteIds.has(i.container_id)));
  const looseProps = props.filter((p) => !(p.container_id && toteIds.has(p.container_id)));
  return { totes, inTotes, loose, looseProps, mats, homes: homes.filter(live) };
}

function summarize(im) {
  const units = im.loose.reduce((s, i) => s + (Number(i.quantity_on_hand) || 0), 0);
  const reserved = im.loose.reduce((s, i) => s + (Number(i.quantity_reserved) || 0), 0);
  return {
    totes: im.totes.length,
    tote_stock_records: im.inTotes.length,
    loose_inventory_records: im.loose.length,
    loose_inventory_units: units,
    loose_reserved_units: reserved,
    loose_stored_property: im.looseProps.length,
    material_instances: im.mats.length,
    totes_with_this_home: im.homes.length,
    total_moving: im.totes.length + im.loose.length + im.looseProps.length + im.mats.length,
  };
}

Deno.serve(async (req) => {
  try {
    if (req.method !== 'POST') return reply({ error: 'Method not allowed' }, 405);
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return reply({ error: 'Unauthenticated' }, 401);
    const db = base44.asServiceRole;
    let staff = user.role === 'admin';
    if (!staff) staff = (await db.entities.TeamMember.filter({ user_id: user.id })).some((m) => m.active !== false && m.is_achtung_kraft_member === true);
    if (!staff) return reply({ error: 'AK staff access required' }, 403);

    const body = await req.json().catch(() => ({}));
    const action = body?.action;
    const id = String(body?.location_id || '');
    if (!HEX.test(id)) return reply({ error: 'Valid location_id required' }, 400);
    if (!['preview', 'remove'].includes(action)) return reply({ error: 'Unknown action' }, 400);
    let mode = MODES.includes(body.mode) ? body.mode : 'this_only';

    const all = await db.entities.Location.list('sort_order', BIG);
    const byId = new Map(all.map((l) => [l.id, l]));
    const target = byId.get(id);
    if (!target) return reply({ error: 'Location not found' }, 404);
    if (target.removal_state === 'removed') return reply({ success: true, already_removed: true, location: { id, name: target.location_area } });

    const [journal] = (await db.entities.LocationRemoval.filter({ location_id: id, status: 'in_progress' }, 'created_date', 5));
    if (journal) mode = journal.mode;
    const unassigned = all.find((l) => l.system_key === 'unassigned' && l.active !== false)
      || all.find((l) => l.location_area === 'UNASSIGNED_SYSTEM' && l.active !== false);
    const p = plan(all, byId, target, mode);
    const removedIds = journal ? [...new Set([...(journal.removed_location_ids || []), ...p.removedIds])] : p.removedIds;
    const blockers = [];
    if (p.protectedHits.length) blockers.push(`${p.protectedHits.join(', ')} ${p.protectedHits.length === 1 ? 'is a system location' : 'are system locations'} required by the app and cannot be removed.`);
    if (!unassigned) blockers.push('The system Unassigned location is missing, so contents have nowhere safe to go.');
    if (p.conflicts.length && !journal) blockers.push(`Sublocation name already used where it would move: ${p.conflicts.join(', ')}. Rename it first.`);

    const im = await impact(db, removedIds);
    const counts = summarize(im);
    const preview = {
      location: { id, name: target.location_area, path: pathText(byId, id), active: target.active !== false, removal_state: target.removal_state || null },
      mode, resuming: !!journal,
      descendant_locations: p.desc.length,
      locations_removed: removedIds.length,
      sublocations_kept: p.kept.map((k) => ({ id: k.id, name: k.location_area })),
      kept_move_to: p.newParent ? pathText(byId, p.newParent) : 'Top level',
      unassigned: unassigned ? { id: unassigned.id, name: 'Unassigned' } : null,
      counts, empty: counts.total_moving === 0 && counts.totes_with_this_home === 0,
      blockers,
    };
    if (action === 'preview') return reply({ success: true, preview });

    if (blockers.length) return reply({ error: blockers[0], blockers, preview }, 409);
    if (body.confirm !== true) return reply({ error: 'Confirmation required', preview }, 400);

    const now = new Date().toISOString();
    let rec = journal;
    if (!rec) {
      rec = await db.entities.LocationRemoval.create({
        location_id: id, location_path: preview.location.path, mode, status: 'in_progress',
        removed_location_ids: removedIds, destination_location_id: unassigned.id,
        reparented: [], moved_containers: [], moved_inventory_items: [], moved_stored_property: [],
        moved_material_instances: [], cleared_home_containers: [], counts,
        requested_by: user.id, requested_by_name: user.full_name || user.email || '', started_at: now,
      });
      // Two simultaneous requests: the earliest journal wins; moves are idempotent either way.
      const open = await db.entities.LocationRemoval.filter({ location_id: id, status: 'in_progress' }, 'created_date', 5);
      if (open.length > 1 && open[0].id !== rec.id) { await db.entities.LocationRemoval.delete(rec.id); rec = open[0]; }
    }
    const rid = rec.id;
    const dest = rec.destination_location_id || unassigned.id;
    const interruptAfter = user.role === 'admin' ? body.simulate_interrupt_after : null;
    const stop = () => reply({ error: 'Removal interrupted (test). Run Remove again to finish safely.', removal_id: rid, interrupted: true }, 503);
    const log = { ...rec };
    const save = (patch) => db.entities.LocationRemoval.update(rid, patch);

    // 1. Lock: inactive + removing → every destination guard rejects these locations from now on.
    await batches(removedIds, (lid) => db.entities.Location.update(lid, { active: false, removal_state: 'removing', removal_id: rid }));
    if (interruptAfter === 'lock') return stop();

    // 2. Keep immediate sublocations (this_only): move them up to the removed location's parent.
    if (rec.mode === 'this_only') {
      const fresh = await db.entities.Location.filter({ parent_id: id }, 'sort_order', BIG);
      const keep = fresh.filter((l) => !removedIds.includes(l.id) && l.removal_state !== 'removed');
      const toParent = target.parent_id && !removedIds.includes(target.parent_id) ? target.parent_id : null;
      await batches(keep, (l) => db.entities.Location.update(l.id, { parent_id: toParent }));
      log.reparented = [...(log.reparented || []), ...keep.map((l) => ({ id: l.id, name: l.location_area, from_parent_id: id, to_parent_id: toParent }))];
      if (keep.length) await save({ reparented: log.reparented });
    }

    // 3. Totes move whole through the canonical container move.
    const cur = await impact(db, removedIds);
    const moved = [];
    await batches(cur.totes, async (c) => {
      const res = await base44.functions.invoke('transferInventoryBatch', {
        transfer_type: 'container_move', container_id: c.id, destination_location_id: dest,
        idempotency_key: `locrm_${rid}_ctr_${c.id}`,
        notes: `Location removed (${preview.location.path}): tote moved to Unassigned`,
      });
      if (res?.data?.error) throw new Error(`Tote ${c.short_code || c.name}: ${res.data.error}`);
      moved.push({ id: c.id, name: c.name, short_code: c.short_code || null, from_location_id: c.location_id, transfer_id: res?.data?.transfer_id || null });
    }, 3);
    if (moved.length) { log.moved_containers = [...(log.moved_containers || []), ...moved]; await save({ moved_containers: log.moved_containers }); }
    if (interruptAfter === 'containers') return stop();

    // 4. Loose stock records: whole-record reassignment (no split, no quantity/cost/reservation change).
    // The canonical line move (transferInventoryBatch) only moves unreserved quantity into a new record,
    // which would strand reservations and restricted/PO links, so the record itself is reassigned here.
    // History is written BEFORE the record moves and every step is idempotent, so an interruption can
    // never leave a moved record without its history.
    const after = await impact(db, removedIds);
    const snap = (i) => ({ id: i.id, part_id: i.part_id, from_location_id: i.location_id, container_id: i.container_id || null,
      quantity_on_hand: Number(i.quantity_on_hand) || 0, quantity_reserved: Number(i.quantity_reserved) || 0,
      purchase_cost: i.purchase_cost ?? null, restricted_commitment_id: i.restricted_commitment_id || null, transfer_id: null });
    // Write-ahead: journal every record before it moves (earlier entries are never overwritten).
    const known = new Set((log.moved_inventory_items || []).map((m) => m.id));
    const ahead = after.loose.filter((i) => !known.has(i.id)).map(snap);
    if (ahead.length) { log.moved_inventory_items = [...(log.moved_inventory_items || []), ...ahead]; await save({ moved_inventory_items: log.moved_inventory_items }); }
    const movedItems = [];
    await batches(after.loose, async (i) => {
      const key = `locrm_${rid}_item_${i.id}`;
      const qty = Number(i.quantity_on_hand) || 0;
      const reserved = Number(i.quantity_reserved) || 0;
      const [doneLog] = await db.entities.InventoryMutationLog.filter({ idempotency_key: key });
      let [tf] = await db.entities.InventoryTransfer.filter({ batch_id: `locrm_${rid}`, inventory_item_id: i.id });
      if (!tf) tf = await db.entities.InventoryTransfer.create({
        part_id: i.part_id, inventory_item_id: i.id, from_location_id: i.location_id, to_location_id: dest, qty_moved: qty,
        transfer_type: 'admin_correction', transfer_reason: 'correction', transfer_status: 'completed',
        from_container_id: i.container_id || null, to_container_id: i.container_id || null,
        performed_by: user.id, performed_at: now, batch_id: `locrm_${rid}`,
        notes: `Location removed (${preview.location.path}, removal ${rid}): whole stock record reassigned to Unassigned. Quantity ${qty}, reserved ${reserved}, cost and links unchanged.`,
      });
      const [audit] = await db.entities.InventoryAuditLog.filter({ related_entity_type: 'InventoryTransfer', related_entity_id: tf.id });
      if (!audit) await db.entities.InventoryAuditLog.create({
        part_id: i.part_id, inventory_item_id: i.id, action_type: 'move', qty_before: qty, qty_after: qty, qty_changed: 0,
        from_location_id: i.location_id, to_location_id: dest, performed_by: user.id, performed_at: now,
        notes: `Location removal ${rid}: physical reassignment only (no stock change, reserved ${reserved} kept)`, related_entity_type: 'InventoryTransfer', related_entity_id: tf.id,
      });
      if (!doneLog) await db.entities.InventoryMutationLog.create({
        idempotency_key: key, mutation_type: 'move', part_id: i.part_id, inventory_item_id: i.id,
        from_location_id: i.location_id, to_location_id: dest, qty, qty_before: qty, qty_after: qty,
        user_id: user.id, result_status: 'success', mutation_record_id: tf.id,
        payload_snapshot: JSON.stringify({ location_removal_id: rid, whole_record_reassignment: true, quantity_reserved: reserved }),
      });
      if (interruptAfter === 'item_history') return; // test: history written, record not yet moved
      // Move last: the record only leaves the removed location once its history exists.
      await db.entities.InventoryItem.update(i.id, { location_id: dest });
      movedItems.push({ id: i.id, transfer_id: tf.id });
    });
    if (interruptAfter === 'item_history') return stop();

    // 5. Loose stored property, material instances, tote home pointers.
    const movedProps = [];
    await batches(after.looseProps, async (sp) => {
      await db.entities.StoredProperty.update(sp.id, { location_id: dest, last_updated_by: user.id });
      await db.entities.StorageCustodyEvent.create({
        event_type: 'move_property', stored_property_id: sp.id, from_location_id: sp.location_id, to_location_id: dest,
        client_account_id: sp.client_account_id || null, project_id: sp.project_id || null,
        performed_by: user.id, performed_at: now, action_key: `locrm_${rid}_sp_${sp.id}`,
        notes: 'Location removed: moved to Unassigned', details: { location_removal_id: rid },
      });
      movedProps.push({ id: sp.id, from_location_id: sp.location_id });
    });
    await batches(after.mats, (m) => db.entities.MaterialInstance.update(m.id, { current_location_id: dest }));
    await batches(after.homes, (c) => db.entities.StorageContainer.update(c.id, { home_location_id: null }));
    await save({
      moved_inventory_items: (log.moved_inventory_items || []).map((m) => {
        const t = movedItems.find((x) => x.id === m.id);
        return t ? { ...m, transfer_id: t.transfer_id } : m;
      }),
      moved_stored_property: [...(log.moved_stored_property || []), ...movedProps],
      moved_material_instances: [...(log.moved_material_instances || []), ...after.mats.map((m) => ({ id: m.id, from_location_id: m.current_location_id }))],
      cleared_home_containers: [...(log.cleared_home_containers || []), ...after.homes.map((c) => ({ id: c.id, home_location_id: c.home_location_id }))],
    });

    // 6. Verify, then mark removed. Never report success while anything still points here.
    const left = summarize(await impact(db, removedIds));
    if (left.total_moving > 0 || left.totes_with_this_home > 0) {
      await save({ last_error: `Still assigned: ${JSON.stringify(left)}` });
      return reply({ error: 'Some records could not be moved yet. Run Remove again to finish safely.', removal_id: rid, remaining: left }, 409);
    }
    await batches(removedIds, (lid) => db.entities.Location.update(lid, { active: false, removal_state: 'removed', removed_at: now, removed_by: user.full_name || user.email || user.id }));
    const final = await save({ status: 'completed', completed_at: new Date().toISOString(), last_error: null });
    return reply({
      success: true, removal_id: rid, mode: rec.mode,
      removed_locations: removedIds.length,
      reparented: (final.reparented || []).length,
      moved: {
        totes: (final.moved_containers || []).length,
        loose_inventory_records: (final.moved_inventory_items || []).length,
        stored_property: (final.moved_stored_property || []).length,
        material_instances: (final.moved_material_instances || []).length,
      },
      unassigned_location_id: dest,
    });
  } catch (e) {
    return reply({ error: e?.response?.data?.error || e?.message || 'Location removal error' }, 500);
  }
});
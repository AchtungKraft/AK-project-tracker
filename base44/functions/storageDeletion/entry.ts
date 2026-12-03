import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';

/**
 * Storage deletion (E.7.3). Soft-delete only: records are flagged, never destroyed, and files are
 * never removed (a file may be shared by other records). Every operation is journaled in
 * StorageCustodyEvent (pending -> completed) under a client op_key, so a retry resumes it.
 *
 * Actions:
 *   preview          {container_id, target: photos|content|container, photo_ids?, entry_id?}
 *   delete_photos    {container_id, photo_ids, op_key}                         AK staff
 *   delete_content   {container_id, entry_id, photo_mode: keep_unsorted|delete, op_key}  AK staff
 *   delete_container {container_id, confirm_code, op_key}                      admins only
 *
 * Never touches inventory, reservations, transfers, purchasing, financial or label/number records.
 */
const respond = (d, s = 200) => Response.json(d, { status: s });
const idOk = (s) => typeof s === 'string' && /^[a-zA-Z0-9_-]{12,120}$/.test(s);
const live = (c) => c && c.active !== false && c.status !== 'archived';
const MAX_PHOTOS = 200;
const BIG = 5000;

class Fail extends Error { constructor(status, msg, code, extra) { super(msg); this.status = status; this.code = code; this.extra = extra; } }

async function inBatches(items, fn, size = 6) {
  for (let i = 0; i < items.length; i += size) await Promise.all(items.slice(i, i + size).map(fn));
}

async function activeCount(db, entryIds) {
  const totals = new Map();
  if (!entryIds.length) return totals;
  const rows = await db.entities.StoredPropertyPhoto.filter({ stored_property_id: { $in: entryIds }, archived: false }, '-created_date', BIG);
  for (const r of rows) totals.set(r.stored_property_id, (totals.get(r.stored_property_id) || 0) + 1);
  return totals;
}

/* ── Photos ── */
async function planPhotos(db, container, photoIds) {
  if (!Array.isArray(photoIds) || !photoIds.length) throw new Fail(400, 'Select at least one photo');
  const ids = [...new Set(photoIds)];
  if (ids.length > MAX_PHOTOS) throw new Fail(400, `Select at most ${MAX_PHOTOS} photos at a time`);
  if (!ids.every(idOk)) throw new Fail(400, 'Invalid photo id');
  const photos = await db.entities.StoredPropertyPhoto.filter({ id: { $in: ids } }, '-created_date', ids.length + 5);
  if (photos.length !== ids.length) throw new Fail(404, 'Some selected photos no longer exist');
  if (photos.some((p) => p.archived || p.container_id !== container.id)) throw new Fail(409, 'All selected photos must be active photos of this tote');
  const entryIds = [...new Set(photos.map((p) => p.stored_property_id).filter(Boolean))];
  const entries = entryIds.length ? await db.entities.StoredProperty.filter({ id: { $in: entryIds } }) : [];
  const totals = await activeCount(db, entryIds);
  const out = new Map();
  for (const p of photos) if (p.stored_property_id) out.set(p.stored_property_id, (out.get(p.stored_property_id) || 0) + 1);
  const retire = [];
  for (const e of entries) {
    if (e.converted_inventory_item_id) throw new Fail(409, `"${e.name}" is linked to tracked inventory. Its photos cannot be deleted here.`, 'INVENTORY_LINKED');
    if ((totals.get(e.id) || 0) - (out.get(e.id) || 0) <= 0) {
      if (e.catalog_part_id) throw new Fail(409, `"${e.name}" is identified as a catalog part and would have no photos left. Use Delete Content on the item instead.`, 'IDENTIFIED_WOULD_EMPTY');
      retire.push({ id: e.id, name: e.name });
    }
  }
  return { photo_ids: ids, unsorted: photos.filter((p) => !p.stored_property_id).length, grouped: photos.filter((p) => p.stored_property_id).length, retire };
}

/* ── Content entry ── */
async function planContent(db, container, entryId) {
  if (!idOk(entryId)) throw new Fail(400, 'Valid entry_id required');
  const [entry] = await db.entities.StoredProperty.filter({ id: entryId, container_id: container.id });
  if (!entry || entry.status !== 'in_storage') throw new Fail(404, 'That item is no longer in this tote');
  const photos = await db.entities.StoredPropertyPhoto.filter({ stored_property_id: entry.id, archived: false }, 'sort_order', BIG);
  let partName = null;
  if (entry.catalog_part_id) {
    const [part] = await db.entities.Part.filter({ id: entry.catalog_part_id });
    partName = part?.part_name || part?.vendor_part_number || 'Catalog part';
  }
  const blockers = entry.converted_inventory_item_id
    ? ['This item is linked to tracked Parts Tracker inventory. Change or remove that stock in Parts Tracker first; it is never deleted from here.'] : [];
  return {
    entry, photo_ids: photos.map((p) => p.id),
    summary: {
      name: entry.name, photo_count: photos.length, identified: !!entry.catalog_part_id, part_name: partName,
      inventory_linked: !!entry.converted_inventory_item_id, client_owned: entry.ownership_type === 'client' || !!entry.client_account_id,
      blockers,
    },
  };
}

/* ── Whole tote ── */
async function inspectContainer(db, container) {
  const [items, transfers, entries, boxPhotos] = await Promise.all([
    db.entities.InventoryItem.filter({ container_id: container.id }, '-updated_date', BIG),
    db.entities.InventoryTransfer.filter({ transfer_status: 'pending', $or: [{ container_id: container.id }, { from_container_id: container.id }, { to_container_id: container.id }] }, '-created_date', 50),
    db.entities.StoredProperty.filter({ container_id: container.id, status: 'in_storage' }, '-created_date', BIG),
    db.entities.StoredPropertyPhoto.filter({ container_id: container.id, archived: false }, '-created_date', BIG),
  ]);
  const entryPhotos = entries.length ? await db.entities.StoredPropertyPhoto.filter({ stored_property_id: { $in: entries.map((e) => e.id) }, archived: false }, '-created_date', BIG) : [];
  const photoIds = [...new Set([...boxPhotos, ...entryPhotos].map((p) => p.id))];
  const stocked = items.filter((i) => (i.quantity_on_hand || 0) > 0 || (i.quantity_reserved || 0) > 0);
  const zeroIds = items.filter((i) => !stocked.includes(i)).map((i) => i.id);
  const reservations = zeroIds.length ? await db.entities.InventoryReservation.filter({ inventory_item_id: { $in: zeroIds }, status: 'active' }, '-created_date', 50) : [];
  const partIds = [...new Set(stocked.map((i) => i.part_id).filter((id) => /^[a-fA-F0-9]{24}$/.test(String(id || ''))))];
  const parts = partIds.length ? await db.entities.Part.filter({ id: { $in: partIds } }) : [];
  const pName = new Map(parts.map((p) => [p.id, p.part_name || p.vendor_part_number || 'Part']));
  const linked = entries.filter((e) => e.converted_inventory_item_id);
  const blockers = [];
  if (stocked.length) blockers.push(`${stocked.length} inventory record${stocked.length === 1 ? '' : 's'} still in this tote. Move or adjust the stock in Parts Tracker first.`);
  if (reservations.length) blockers.push(`${reservations.length} active reservation${reservations.length === 1 ? '' : 's'} on stock in this tote. Release or move them first.`);
  if (transfers.length) blockers.push(`${transfers.length} pending move${transfers.length === 1 ? '' : 's'} involve this tote. Complete or cancel them first.`);
  if (linked.length) blockers.push(`${linked.length} documented item${linked.length === 1 ? ' is' : 's are'} linked to tracked inventory: ${linked.slice(0, 5).map((e) => e.name).join(', ')}.`);
  const warnings = [];
  if (container.client_account_id) warnings.push('This tote belongs to a client. Their photo documentation will be removed from active views (records are kept).');
  if (container.project_id) warnings.push('This tote is associated with a project. The project itself is not changed.');
  return {
    entries, photoIds, blockers, warnings,
    summary: {
      name: container.name, short_code: container.short_code || null,
      entries: entries.length, identified_entries: entries.filter((e) => e.catalog_part_id).length,
      photos: photoIds.length, unsorted_photos: boxPhotos.filter((p) => !p.stored_property_id).length,
      inventory: stocked.slice(0, 20).map((i) => ({ part_name: pName.get(i.part_id) || 'Part', on_hand: i.quantity_on_hand || 0, reserved: i.quantity_reserved || 0 })),
      empty_inventory_records: zeroIds.length, pending_transfers: transfers.length, active_reservations: reservations.length,
      blockers, warnings, can_delete: blockers.length === 0,
    },
  };
}

/* ── Journal ── */
async function applyPlan(db, user, d, eventId) {
  const now = new Date().toISOString();
  const stamp = { deleted_at: now, deleted_by: user.id, deletion_event_id: eventId };
  await inBatches(d.unsort_photo_ids || [], (id) => db.entities.StoredPropertyPhoto.update(id, { stored_property_id: null, sort_order: 0 }));
  await inBatches(d.delete_photo_ids || [], (id) => db.entities.StoredPropertyPhoto.update(id, { archived: true, ...stamp }));
  await inBatches(d.retire_entry_ids || [], async (id) => {
    const left = await db.entities.StoredPropertyPhoto.filter({ stored_property_id: id, archived: false }, '-created_date', 1);
    if (!left.length) await db.entities.StoredProperty.update(id, { status: 'retired', retired_at: now, retired_by: user.id, retired_reason: 'All photos deleted', last_updated_by: user.id });
  });
  await inBatches(d.delete_entry_ids || [], (id) => db.entities.StoredProperty.update(id, { status: 'deleted', retired_at: now, retired_by: user.id, retired_reason: d.reason || 'Deleted', last_updated_by: user.id }));
  if (d.archive_container_id) {
    await db.entities.StorageContainer.update(d.archive_container_id, { active: false, status: 'archived', ...stamp });
  }
}

async function complete(db, ev) {
  return db.entities.StorageCustodyEvent.update(ev.id, { details: { ...ev.details, state: 'completed', completed_at: new Date().toISOString() } });
}

/** A key already used: resume an interrupted run, or return the finished one. */
async function replay(db, user, container, actionKey) {
  const [prior] = await db.entities.StorageCustodyEvent.filter({ container_id: container.id, action_key: actionKey }, 'created_date', 1);
  if (!prior) return null;
  if (prior.details?.state !== 'completed') {
    await applyPlan(db, user, prior.details, prior.id);
    return { ...summary(await complete(db, prior)), resumed: true };
  }
  return { ...summary(prior), idempotent_hit: true };
}

const summary = (ev) => ({
  event_id: ev.id, event_type: ev.event_type,
  deleted_photos: ev.details?.delete_photo_ids?.length || 0, unsorted_photos: ev.details?.unsort_photo_ids?.length || 0,
  retired_entries: ev.details?.retire_entry_ids?.length || 0, deleted_entries: ev.details?.delete_entry_ids?.length || 0,
  container_deleted: !!ev.details?.archive_container_id,
});

async function journal(db, user, container, type, actionKey, details, propertyId) {
  return db.entities.StorageCustodyEvent.create({
    event_type: type, container_id: container.id, stored_property_id: propertyId || undefined,
    project_id: container.project_id || undefined, client_account_id: container.client_account_id || undefined,
    from_location_id: container.location_id || undefined,
    performed_by: user.id, performed_at: new Date().toISOString(), action_key: actionKey,
    notes: 'Soft delete: records kept, files kept; no inventory, purchasing or financial changes',
    details: { ...details, state: 'pending', performed_by_name: user.full_name || user.email || null },
  });
}

async function run(db, user, container, type, actionKey, details, propertyId) {
  const ev = await journal(db, user, container, type, actionKey, details, propertyId);
  await applyPlan(db, user, ev.details, ev.id);
  return summary(await complete(db, ev));
}

async function deleteContainer(db, user, container, body, actionKey) {
  if (typeof body.confirm_code !== 'string' || body.confirm_code.trim().toUpperCase() !== String(container.short_code || container.name || '').trim().toUpperCase()) {
    throw new Fail(400, 'Type the tote number exactly to confirm', 'CONFIRM_MISMATCH');
  }
  const first = await inspectContainer(db, container);
  if (first.blockers.length) throw new Fail(409, 'This tote cannot be deleted yet', 'BLOCKED', { preview: first.summary });
  const plan = (r) => ({
    operation: 'delete_container', reason: 'Tote / box deleted', delete_photo_ids: r.photoIds,
    delete_entry_ids: r.entries.map((e) => e.id), archive_container_id: container.id,
    short_code: container.short_code || null, location_id: container.location_id || null, snapshot: r.summary,
  });
  // Journal first so an interrupted run can always be resumed by retrying with the same key.
  const ev = await journal(db, user, container, 'container_delete', actionKey, plan(first), null);
  // Lock: an inactive tote is rejected by every move and inventory path; then re-check under the lock.
  await db.entities.StorageContainer.update(container.id, { active: false });
  const again = await inspectContainer(db, container);
  if (again.blockers.length) {
    await db.entities.StorageContainer.update(container.id, { active: true });
    await db.entities.StorageCustodyEvent.update(ev.id, { action_key: `${actionKey}_aborted_${Date.now()}`, details: { ...ev.details, state: 'aborted', aborted_reason: again.blockers } });
    throw new Fail(409, 'Something was added to this tote while deleting. Nothing was deleted.', 'BLOCKED', { preview: again.summary });
  }
  const fresh = await db.entities.StorageCustodyEvent.update(ev.id, { details: { ...ev.details, ...plan(again), state: 'pending' } });
  await applyPlan(db, user, fresh.details, ev.id);
  return summary(await complete(db, fresh));
}

Deno.serve(async (req) => {
  try {
    if (req.method !== 'POST') return respond({ error: 'Method not allowed' }, 405);
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return respond({ error: 'Unauthenticated' }, 401);
    const db = base44.asServiceRole;
    const isAdmin = user.role === 'admin';
    let staff = isAdmin;
    if (!staff) {
      const members = await db.entities.TeamMember.filter({ user_id: user.id });
      staff = members.some((m) => m.is_achtung_kraft_member === true && m.active !== false);
    }
    if (!staff) return respond({ error: 'AK staff only' }, 403);
    const body = await req.json().catch(() => ({}));
    const action = body?.action;
    if (!['preview', 'delete_photos', 'delete_content', 'delete_container'].includes(action)) return respond({ error: 'Unsupported deletion operation' }, 400);
    if (action === 'delete_container' && !isAdmin) return respond({ error: 'Only administrators can delete a tote / box' }, 403);
    if (!idOk(body.container_id)) return respond({ error: 'Valid container_id required' }, 400);
    const [container] = await db.entities.StorageContainer.filter({ id: body.container_id });
    if (!container) return respond({ error: 'Tote not found' }, 404);

    if (action === 'preview') {
      if (!live(container)) return respond({ error: 'This tote is no longer active' }, 404);
      if (body.target === 'photos') return respond({ success: true, preview: await planPhotos(db, container, body.photo_ids) });
      if (body.target === 'content') return respond({ success: true, preview: (await planContent(db, container, body.entry_id)).summary });
      if (body.target === 'container') return respond({ success: true, preview: { ...(await inspectContainer(db, container)).summary, is_admin: isAdmin } });
      return respond({ error: 'Unknown preview target' }, 400);
    }

    if (!idOk(body.op_key)) return respond({ error: 'Stable op_key required' }, 400);
    const actionKey = 'del_' + body.op_key;
    const done = await replay(db, user, container, actionKey);
    if (done) return respond({ success: true, ...done });
    if (!live(container)) return respond({ error: 'This tote is no longer active' }, 404);

    if (action === 'delete_photos') {
      const plan = await planPhotos(db, container, body.photo_ids);
      const details = { operation: 'delete_photos', reason: 'Photos deleted', delete_photo_ids: plan.photo_ids, retire_entry_ids: plan.retire.map((r) => r.id) };
      return respond({ success: true, ...(await run(db, user, container, 'photo_delete', actionKey, details, null)) });
    }
    if (action === 'delete_content') {
      if (!['keep_unsorted', 'delete'].includes(body.photo_mode)) return respond({ error: 'Choose what happens to the photos' }, 400);
      const plan = await planContent(db, container, body.entry_id);
      if (plan.summary.blockers.length) throw new Fail(409, plan.summary.blockers[0], 'INVENTORY_LINKED');
      const details = {
        operation: 'delete_content', photo_mode: body.photo_mode, reason: 'Content entry deleted', entry_name: plan.entry.name,
        delete_entry_ids: [plan.entry.id],
        ...(body.photo_mode === 'delete' ? { delete_photo_ids: plan.photo_ids } : { unsort_photo_ids: plan.photo_ids }),
      };
      return respond({ success: true, ...(await run(db, user, container, 'content_delete', actionKey, details, plan.entry.id)) });
    }
    return respond({ success: true, ...(await deleteContainer(db, user, container, body, actionKey)) });
  } catch (error) {
    if (error instanceof Fail) return respond({ error: error.message, code: error.code || null, ...(error.extra || {}) }, error.status);
    return respond({ error: error?.message || 'Storage deletion service error' }, 500);
  }
});
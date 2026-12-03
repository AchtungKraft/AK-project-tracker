import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';

/**
 * Storage deletion (E.7.3 / E.7.4). Soft-delete only: records are flagged, never destroyed, and files are
 * never removed (a file may be shared by other records). Every operation is journaled in
 * StorageCustodyEvent (pending -> completed) under a client op_key, so a retry resumes it.
 *
 * Actions:
 *   preview          {container_id, target: photos|content|container, photo_ids?, entry_id?}
 *   delete_photos    {container_id, photo_ids, op_key}                         AK staff
 *   delete_content   {container_id, entry_id, photo_mode: keep_unsorted|delete, op_key}  AK staff
 *   delete_container {container_id, confirm_code, op_key}                      admins only
 *
 * Concurrency (E.7.4):
 *   - Whole-tote deletion first wins an atomic compare-and-set claim on the tote (active -> inactive +
 *     deletion_claim_key). Only the claim holder journals, so one deletion = one history event.
 *     Concurrent requests wait for and return (or, if abandoned, resume) the holder's operation.
 *   - Photo / content deletions: if two requests with the same op_key both journal, the later
 *     journal entry is removed before anything is applied and that request returns the first one's result.
 *
 * Photos of inventory-linked items may be deleted (documentation only) as long as the item keeps
 * at least one photo. The inventory-linked item itself is never deleted from here.
 * Never touches inventory, reservations, transfers, purchasing, financial or label/number records.
 */
const respond = (d, s = 200) => Response.json(d, { status: s });
const idOk = (s) => typeof s === 'string' && /^[a-zA-Z0-9_-]{12,120}$/.test(s);
const live = (c) => c && c.active !== false && c.status !== 'archived';
const MAX_PHOTOS = 200;
const BIG = 5000;
const FRESH_MS = 60000;      // a pending journal younger than this belongs to a request still running
const STALE_CLAIM_MS = 120000; // a tote claim with no journal after this was abandoned before any change
const BUSY_WINDOW_MS = 3600000; // other unfinished storage operations this recent block tote deletion
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ageOf = (ev) => Date.now() - Date.parse(ev?.performed_at || ev?.created_date || 0);

class Fail extends Error { constructor(status, msg, code, extra) { super(msg); this.status = status; this.code = code; this.extra = extra; } }
class Twin extends Error { constructor(eventId) { super('twin'); this.eventId = eventId; } }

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
    if ((totals.get(e.id) || 0) - (out.get(e.id) || 0) > 0) continue;
    // Documentation only: tracked items keep at least one photo so the record never goes blank.
    if (e.converted_inventory_item_id) throw new Fail(409, `"${e.name}" is tracked inventory and must keep at least one photo. Capture the replacement photo first, then delete the old one.`, 'INVENTORY_LINKED_WOULD_EMPTY');
    if (e.catalog_part_id) throw new Fail(409, `"${e.name}" is identified as a catalog part and would have no photos left. Use Delete Content on the item instead.`, 'IDENTIFIED_WOULD_EMPTY');
    if (e.status === 'in_storage') retire.push({ id: e.id, name: e.name });
  }
  return {
    photo_ids: ids, unsorted: photos.filter((p) => !p.stored_property_id).length, grouped: photos.filter((p) => p.stored_property_id).length, retire,
    tracked_items: entries.filter((e) => e.converted_inventory_item_id).map((e) => e.name),
  };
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
async function inspectContainer(db, container, ownEventId) {
  const touching = { $or: [{ container_id: container.id }, { from_container_id: container.id }, { to_container_id: container.id }] };
  const [items, transfers, entries, boxPhotos, events] = await Promise.all([
    db.entities.InventoryItem.filter({ container_id: container.id }, '-updated_date', BIG),
    db.entities.InventoryTransfer.filter({ transfer_status: 'pending', ...touching }, '-created_date', 50),
    db.entities.StoredProperty.filter({ container_id: container.id, status: 'in_storage' }, '-created_date', BIG),
    db.entities.StoredPropertyPhoto.filter({ container_id: container.id, archived: false }, '-created_date', BIG),
    db.entities.StorageCustodyEvent.filter(touching, '-created_date', 100),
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
  // Unfinished organizing / content-move / deletion journals on this tote (interrupted storage operations).
  const unfinished = events.filter((e) => e.id !== ownEventId && e.details?.state === 'pending' && ageOf(e) < BUSY_WINDOW_MS);
  const blockers = [];
  if (stocked.length) blockers.push(`${stocked.length} inventory record${stocked.length === 1 ? '' : 's'} still in this tote. Move or adjust the stock in Parts Tracker first.`);
  if (reservations.length) blockers.push(`${reservations.length} active reservation${reservations.length === 1 ? '' : 's'} on stock in this tote. Release or move them first.`);
  if (transfers.length) blockers.push(`${transfers.length} pending move${transfers.length === 1 ? '' : 's'} involve this tote. Complete or cancel them first.`);
  if (linked.length) blockers.push(`${linked.length} documented item${linked.length === 1 ? ' is' : 's are'} linked to tracked inventory: ${linked.slice(0, 5).map((e) => e.name).join(', ')}.`);
  if (unfinished.length) blockers.push(`${unfinished.length} storage operation${unfinished.length === 1 ? ' is' : 's are'} still running on this tote (organizing, moving or deleting). Wait a moment and try again.`);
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
      unfinished_operations: unfinished.length,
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

const summary = (ev) => ({
  event_id: ev.id, event_type: ev.event_type,
  deleted_photos: ev.details?.delete_photo_ids?.length || 0, unsorted_photos: ev.details?.unsort_photo_ids?.length || 0,
  retired_entries: ev.details?.retire_entry_ids?.length || 0, deleted_entries: ev.details?.delete_entry_ids?.length || 0,
  container_deleted: !!ev.details?.archive_container_id,
});

/** Wait for another request's operation to finish and return its result. */
async function awaitEvent(db, eventId, ms = 20000) {
  const until = Date.now() + ms;
  while (Date.now() < until) {
    const [ev] = await db.entities.StorageCustodyEvent.filter({ id: eventId });
    if (!ev) throw new Fail(409, 'The other request for this deletion was cancelled. Try again.', 'CONCURRENT_CANCELLED');
    if (ev.details?.state === 'completed') return { ...summary(ev), concurrent: true };
    if (ev.details?.state === 'aborted') throw new Fail(409, 'The deletion was stopped because something changed in this tote. Nothing was deleted.', 'BLOCKED');
    await sleep(700);
  }
  throw new Fail(409, 'This deletion is already in progress. Check again in a moment.', 'IN_PROGRESS');
}

/** A key already used: return the finished run, wait for a running one, or resume an interrupted one. */
async function replay(db, user, container, actionKey) {
  const [prior] = await db.entities.StorageCustodyEvent.filter({ container_id: container.id, action_key: actionKey }, 'created_date', 1);
  if (!prior) return null;
  if (prior.details?.state === 'completed') return { ...summary(prior), idempotent_hit: true };
  if (ageOf(prior) < FRESH_MS) return awaitEvent(db, prior.id);
  if (prior.event_type === 'container_delete') return { ...(await finishContainer(db, user, container, prior, actionKey)), resumed: true };
  await applyPlan(db, user, prior.details, prior.id);
  return { ...summary(await complete(db, prior)), resumed: true };
}

async function journal(db, user, container, type, actionKey, details, propertyId) {
  const ev = await db.entities.StorageCustodyEvent.create({
    event_type: type, container_id: container.id, stored_property_id: propertyId || undefined,
    project_id: container.project_id || undefined, client_account_id: container.client_account_id || undefined,
    from_location_id: container.location_id || undefined,
    performed_by: user.id, performed_at: new Date().toISOString(), action_key: actionKey,
    notes: 'Soft delete: records kept, files kept; no inventory, purchasing or financial changes',
    details: { ...details, state: 'pending', performed_by_name: user.full_name || user.email || null },
  });
  // Same op_key journaled twice at once: the earliest entry wins; this one is removed before anything is applied.
  const twins = await db.entities.StorageCustodyEvent.filter({ container_id: container.id, action_key: actionKey }, 'created_date', 10);
  twins.sort((a, b) => String(a.created_date).localeCompare(String(b.created_date)) || a.id.localeCompare(b.id));
  if (twins[0] && twins[0].id !== ev.id) {
    await db.entities.StorageCustodyEvent.delete(ev.id);
    throw new Twin(twins[0].id);
  }
  return ev;
}

async function run(db, user, container, type, actionKey, details, propertyId) {
  const ev = await journal(db, user, container, type, actionKey, details, propertyId);
  await applyPlan(db, user, ev.details, ev.id);
  return summary(await complete(db, ev));
}

/* ── Tote claim (backend-enforced single deletion) ── */
const takeClaim = async (db, query, actionKey) => (await db.entities.StorageContainer.updateMany(query,
  { $set: { active: false, deletion_claim_key: actionKey, deletion_claimed_at: new Date().toISOString() } })).updated;

const releaseClaim = (db, containerId, actionKey) => db.entities.StorageContainer.updateMany(
  { id: containerId, deletion_claim_key: actionKey, status: { $ne: 'archived' } },
  { $set: { active: true, deletion_claim_key: null, deletion_claimed_at: null } });

/** Returns {} when this request holds the claim, or {result} when another request's operation answered it. */
async function claimContainer(db, user, container, actionKey) {
  if (await takeClaim(db, { id: container.id, active: { $ne: false }, status: { $ne: 'archived' } }, actionKey)) return {};
  const [cur] = await db.entities.StorageContainer.filter({ id: container.id });
  if (!cur || cur.status === 'archived') throw new Fail(409, 'This tote has already been deleted', 'ALREADY_DELETED');
  const heldKey = cur.deletion_claim_key;
  if (!heldKey) throw new Fail(409, 'This tote is not active', 'INACTIVE');
  const until = Date.now() + 20000;
  while (true) {
    const answer = await replay(db, user, container, heldKey);
    if (answer) return { result: answer };
    if (Date.now() - Date.parse(cur.deletion_claimed_at || 0) >= STALE_CLAIM_MS) break;
    if (Date.now() > until) throw new Fail(409, 'This deletion is already in progress. Check again in a moment.', 'IN_PROGRESS');
    await sleep(700);
  }
  // Abandoned claim: the holder stopped before journaling, so nothing changed. Take it over atomically.
  if (await takeClaim(db, { id: container.id, deletion_claim_key: heldKey, status: { $ne: 'archived' } }, actionKey)) return {};
  throw new Fail(409, 'Another deletion of this tote is in progress', 'IN_PROGRESS');
}

const containerPlan = (container, r) => ({
  operation: 'delete_container', reason: 'Tote / box deleted', delete_photo_ids: r.photoIds,
  delete_entry_ids: r.entries.map((e) => e.id), archive_container_id: container.id,
  short_code: container.short_code || null, location_id: container.location_id || null, snapshot: r.summary,
});

/** Under the claim: re-check, then archive. A blocker found now releases the claim; nothing is deleted. */
async function finishContainer(db, user, container, ev, actionKey) {
  const again = await inspectContainer(db, container, ev.id);
  if (again.blockers.length) {
    await releaseClaim(db, container.id, actionKey);
    await db.entities.StorageCustodyEvent.update(ev.id, { action_key: `${actionKey}_aborted_${Date.now()}`, details: { ...ev.details, state: 'aborted', aborted_reason: again.blockers } });
    throw new Fail(409, 'Something changed in this tote while deleting. Nothing was deleted.', 'BLOCKED', { preview: again.summary });
  }
  const fresh = await db.entities.StorageCustodyEvent.update(ev.id, { details: { ...ev.details, ...containerPlan(container, again), state: 'pending' } });
  await applyPlan(db, user, fresh.details, ev.id);
  return summary(await complete(db, fresh));
}

async function deleteContainer(db, user, container, body, actionKey) {
  if (typeof body.confirm_code !== 'string' || body.confirm_code.trim().toUpperCase() !== String(container.short_code || container.name || '').trim().toUpperCase()) {
    throw new Fail(400, 'Type the tote number exactly to confirm', 'CONFIRM_MISMATCH');
  }
  if (container.active === false && !container.deletion_claim_key) throw new Fail(409, 'This tote is not active', 'INACTIVE');
  if (live(container)) {
    const first = await inspectContainer(db, container);
    if (first.blockers.length) throw new Fail(409, 'This tote cannot be deleted yet', 'BLOCKED', { preview: first.summary });
  }
  const claim = await claimContainer(db, user, container, actionKey);
  if (claim.result) return claim.result;
  // Only the claim holder reaches here: journal first so an interrupted run is resumable by retrying.
  let ev;
  try {
    ev = await journal(db, user, container, 'container_delete', actionKey, containerPlan(container, await inspectContainer(db, container)), null);
  } catch (e) {
    if (!(e instanceof Twin)) await releaseClaim(db, container.id, actionKey);
    throw e;
  }
  return finishContainer(db, user, container, ev, actionKey);
}

Deno.serve(async (req) => {
  let db = null;
  try {
    if (req.method !== 'POST') return respond({ error: 'Method not allowed' }, 405);
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 || e.status === 403 ? null : Promise.reject(e)));
    if (!user) return respond({ error: 'Unauthenticated' }, 401);
    db = base44.asServiceRole;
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

    if (action === 'delete_container') {
      if (container.status === 'archived') return respond({ error: 'This tote has already been deleted', code: 'ALREADY_DELETED' }, 409);
      return respond({ success: true, ...(await deleteContainer(db, user, container, body, actionKey)) });
    }
    if (!live(container)) return respond({ error: 'This tote is no longer active' }, 404);

    if (action === 'delete_photos') {
      const plan = await planPhotos(db, container, body.photo_ids);
      const details = { operation: 'delete_photos', reason: 'Photos deleted', delete_photo_ids: plan.photo_ids, retire_entry_ids: plan.retire.map((r) => r.id) };
      return respond({ success: true, ...(await run(db, user, container, 'photo_delete', actionKey, details, null)) });
    }
    if (!['keep_unsorted', 'delete'].includes(body.photo_mode)) return respond({ error: 'Choose what happens to the photos' }, 400);
    const plan = await planContent(db, container, body.entry_id);
    if (plan.summary.blockers.length) throw new Fail(409, plan.summary.blockers[0], 'INVENTORY_LINKED');
    const details = {
      operation: 'delete_content', photo_mode: body.photo_mode, reason: 'Content entry deleted', entry_name: plan.entry.name,
      delete_entry_ids: [plan.entry.id],
      ...(body.photo_mode === 'delete' ? { delete_photo_ids: plan.photo_ids } : { unsort_photo_ids: plan.photo_ids }),
    };
    return respond({ success: true, ...(await run(db, user, container, 'content_delete', actionKey, details, plan.entry.id)) });
  } catch (error) {
    if (error instanceof Twin) {
      try { return respond({ success: true, ...(await awaitEvent(db, error.eventId)) }); }
      catch (e) { if (e instanceof Fail) return respond({ error: e.message, code: e.code || null }, e.status); throw e; }
    }
    if (error instanceof Fail) return respond({ error: error.message, code: error.code || null, ...(error.extra || {}) }, error.status);
    return respond({ error: error?.message || 'Storage deletion service error' }, 500);
  }
});
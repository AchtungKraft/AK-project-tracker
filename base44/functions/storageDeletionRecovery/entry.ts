import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';

/**
 * Recently Deleted (E.7.4). Administrator-only recovery of soft deletions made by storageDeletion.
 * Reuses the deletion journal (StorageCustodyEvent photo_delete / content_delete / container_delete):
 * the same records come back with the same ids, short code and QR identity. Nothing is duplicated,
 * no identities are generated and inventory quantities / reservations are never touched.
 *
 * Actions:
 *   list    {}                 completed deletions not yet restored, newest first
 *   restore {event_id}         one deletion, journaled as photo_restore / content_restore / container_restore
 *
 * Validation before restoring: the parent tote must be active (tote first), the tote's location must still
 * be usable (otherwise it returns to the system Unassigned location), its QR / short code must not be held
 * by another active tote, and each record is restored only while it still carries this deletion's marks.
 */
const respond = (d, s = 200) => Response.json(d, { status: s });
const HEX = /^[a-fA-F0-9]{24}$/;
const live = (c) => c && c.active !== false && c.status !== 'archived';
const DELETE_TYPES = ['photo_delete', 'content_delete', 'container_delete'];
const RESTORE_TYPE = { photo_delete: 'photo_restore', content_delete: 'content_restore', container_delete: 'container_restore' };
const CLEAR = { deleted_at: null, deleted_by: null, deletion_event_id: null };
const usableLoc = (l) => l && l.active !== false && !l.removal_state;

class Fail extends Error { constructor(status, msg) { super(msg); this.status = status; } }

async function inBatches(items, fn, size = 6) {
  for (let i = 0; i < items.length; i += size) await Promise.all(items.slice(i, i + size).map(fn));
}

async function byIds(entity, ids) {
  const list = [...new Set(ids.filter((id) => HEX.test(String(id || ''))))];
  return list.length ? entity.filter({ id: { $in: list } }, '-created_date', list.length + 5) : [];
}

/** Restorable now? Returns null or the reason it must wait. */
function blockerFor(ev, container) {
  if (!container) return 'The tote record no longer exists.';
  if (ev.event_type === 'container_delete') {
    if (live(container)) return 'This tote is already active.';
    if (container.deletion_event_id !== ev.id) return 'This tote was changed after this deletion.';
    return null;
  }
  if (!live(container)) return 'Restore the tote first.';
  return null;
}

async function list(db) {
  const events = await db.entities.StorageCustodyEvent.filter({ event_type: { $in: DELETE_TYPES } }, '-performed_at', 150);
  const open = events.filter((e) => e.details?.state === 'completed' && !e.details?.restored_at);
  const containers = new Map((await byIds(db.entities.StorageContainer, open.map((e) => e.container_id))).map((c) => [c.id, c]));
  return open.map((e) => {
    const c = containers.get(e.container_id);
    const d = e.details || {};
    return {
      event_id: e.id, type: e.event_type, deleted_at: e.performed_at, deleted_by: d.performed_by_name || 'Unknown',
      tote_name: c?.name || d.snapshot?.name || 'Unknown tote', short_code: c?.short_code || d.short_code || null,
      item_name: d.entry_name || null, photo_mode: d.photo_mode || null,
      photos: d.delete_photo_ids?.length || 0, items: d.delete_entry_ids?.length || 0,
      blocked_reason: blockerFor(e, c),
    };
  });
}

/** Unarchive photos only while they still carry this deletion's mark. */
async function unarchivePhotos(db, ev, ids) {
  const photos = (await byIds(db.entities.StoredPropertyPhoto, ids)).filter((p) => p.archived && p.deletion_event_id === ev.id);
  await inBatches(photos, (p) => db.entities.StoredPropertyPhoto.update(p.id, { archived: false, ...CLEAR }));
  return photos;
}

const reopenEntry = (db, id, userId) => db.entities.StoredProperty.update(id, {
  status: 'in_storage', retired_at: null, retired_by: null, retired_reason: null, last_updated_by: userId,
});

async function restoreContainer(db, user, ev, container) {
  const out = { location_changed: false };
  // QR / number identity: never two active totes with the same identity.
  const twins = [
    ...(container.qr_code_value ? await db.entities.StorageContainer.filter({ qr_code_value: container.qr_code_value }) : []),
    ...(container.short_code ? await db.entities.StorageContainer.filter({ short_code: container.short_code }) : []),
  ].filter((c) => c.id !== container.id && live(c));
  if (twins.length) throw new Fail(409, `Another active tote already uses ${container.short_code || 'this QR identity'}. Admin review required.`);
  let locationId = container.location_id || null;
  if (locationId) {
    const [loc] = await db.entities.Location.filter({ id: locationId });
    if (!usableLoc(loc)) {
      const [unassigned] = await db.entities.Location.filter({ system_key: 'unassigned' });
      if (!usableLoc(unassigned)) throw new Fail(409, 'Its old location was removed and the system Unassigned location is missing.');
      out.from_location_id = locationId; locationId = unassigned.id; out.location_changed = true;
    }
  }
  let homeId = container.home_location_id || null;
  if (homeId) { const [home] = await db.entities.Location.filter({ id: homeId }); if (!usableLoc(home)) homeId = null; }
  const entries = (await byIds(db.entities.StoredProperty, ev.details?.delete_entry_ids || []))
    .filter((e) => e.status === 'deleted' && e.container_id === container.id);
  await inBatches(entries, (e) => reopenEntry(db, e.id, user.id));
  const photos = await unarchivePhotos(db, ev, ev.details?.delete_photo_ids || []);
  await db.entities.StorageContainer.update(container.id, {
    active: true, status: 'active', location_id: locationId || undefined, home_location_id: homeId || undefined,
    deletion_claim_key: null, deletion_claimed_at: null, ...CLEAR,
  });
  return { ...out, to_location_id: locationId, restored_entry_ids: entries.map((e) => e.id), restored_photo_ids: photos.map((p) => p.id) };
}

async function restoreContent(db, user, ev, container) {
  const entryId = ev.details?.delete_entry_ids?.[0];
  const [entry] = await byIds(db.entities.StoredProperty, [entryId]);
  if (!entry || entry.container_id !== container.id) throw new Fail(409, 'The item is no longer in this tote.');
  if (entry.status !== 'deleted') throw new Fail(409, 'The item was changed after it was deleted.');
  await reopenEntry(db, entry.id, user.id);
  const photos = await unarchivePhotos(db, ev, ev.details?.delete_photo_ids || []);
  // "Keep photos in Unsorted": re-attach only photos still unsorted in this tote.
  const back = (await byIds(db.entities.StoredPropertyPhoto, ev.details?.unsort_photo_ids || []))
    .filter((p) => !p.archived && !p.stored_property_id && p.container_id === container.id);
  await inBatches(back.map((p, i) => [p, i]), ([p, i]) => db.entities.StoredPropertyPhoto.update(p.id, { stored_property_id: entry.id, sort_order: i }));
  return { restored_entry_ids: [entry.id], restored_photo_ids: photos.map((p) => p.id), reattached_photo_ids: back.map((p) => p.id) };
}

async function restorePhotos(db, user, ev, container) {
  const marked = (await byIds(db.entities.StoredPropertyPhoto, ev.details?.delete_photo_ids || []))
    .filter((p) => p.archived && p.deletion_event_id === ev.id && p.container_id === container.id);
  const entries = new Map((await byIds(db.entities.StoredProperty, marked.map((p) => p.stored_property_id))).map((e) => [e.id, e]));
  const retiredHere = new Set(ev.details?.retire_entry_ids || []);
  const reopened = []; const unsorted = [];
  for (const e of entries.values()) {
    if (e.status === 'retired' && retiredHere.has(e.id) && e.container_id === container.id) { await reopenEntry(db, e.id, user.id); reopened.push(e.id); }
  }
  await inBatches(marked, (p) => {
    const e = entries.get(p.stored_property_id);
    const keepLink = e && e.container_id === container.id && (e.status !== 'deleted' && e.status !== 'retired' || reopened.includes(e.id));
    if (p.stored_property_id && !keepLink) unsorted.push(p.id);
    return db.entities.StoredPropertyPhoto.update(p.id, { archived: false, ...CLEAR, ...(p.stored_property_id && !keepLink ? { stored_property_id: null, sort_order: 0 } : {}) });
  });
  return { restored_photo_ids: marked.map((p) => p.id), reopened_entry_ids: reopened, restored_as_unsorted: unsorted };
}

async function restore(db, user, eventId) {
  if (!HEX.test(String(eventId || ''))) throw new Fail(400, 'Valid event_id required');
  const [ev] = await db.entities.StorageCustodyEvent.filter({ id: eventId });
  if (!ev || !DELETE_TYPES.includes(ev.event_type)) throw new Fail(404, 'Deletion not found');
  const actionKey = `restore_${ev.id}`;
  const [prior] = await db.entities.StorageCustodyEvent.filter({ action_key: actionKey }, 'created_date', 1);
  if (prior?.details?.state === 'completed' || ev.details?.restored_at) return { already_restored: true, restore_event_id: prior?.id || ev.details?.restore_event_id };
  if (ev.details?.state !== 'completed') throw new Fail(409, 'That deletion did not finish, so there is nothing to restore.');
  const [container] = await db.entities.StorageContainer.filter({ id: ev.container_id });
  // An interrupted restore (pending journal) resumes even though part of it is already applied.
  const blocked = prior && container ? null : blockerFor(ev, container);
  if (blocked) throw new Fail(409, blocked);
  // One restore journal per deletion (same dedupe rule as deletion: the earliest wins).
  const rec = prior || await db.entities.StorageCustodyEvent.create({
    event_type: RESTORE_TYPE[ev.event_type], container_id: container.id, stored_property_id: ev.stored_property_id || undefined,
    project_id: container.project_id || undefined, client_account_id: container.client_account_id || undefined,
    performed_by: user.id, performed_at: new Date().toISOString(), action_key: actionKey,
    notes: 'Restored by an administrator: same records and QR identity; inventory and reservations not changed',
    details: { state: 'pending', source_event_id: ev.id, performed_by_name: user.full_name || user.email || null },
  });
  const twins = await db.entities.StorageCustodyEvent.filter({ action_key: actionKey }, 'created_date', 10);
  twins.sort((a, b) => String(a.created_date).localeCompare(String(b.created_date)) || a.id.localeCompare(b.id));
  if (twins[0] && twins[0].id !== rec.id) { await db.entities.StorageCustodyEvent.delete(rec.id); return { already_restored: true, restore_event_id: twins[0].id }; }
  const result = ev.event_type === 'container_delete' ? await restoreContainer(db, user, ev, container)
    : ev.event_type === 'content_delete' ? await restoreContent(db, user, ev, container)
    : await restorePhotos(db, user, ev, container);
  const now = new Date().toISOString();
  await db.entities.StorageCustodyEvent.update(rec.id, {
    to_location_id: result.to_location_id || undefined, from_location_id: result.from_location_id || undefined,
    details: { ...rec.details, ...result, state: 'completed', completed_at: now },
  });
  await db.entities.StorageCustodyEvent.update(ev.id, { details: { ...ev.details, restored_at: now, restored_by: user.id, restored_by_name: user.full_name || user.email || null, restore_event_id: rec.id } });
  return { restore_event_id: rec.id, ...result };
}

Deno.serve(async (req) => {
  try {
    if (req.method !== 'POST') return respond({ error: 'Method not allowed' }, 405);
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 || e.status === 403 ? null : Promise.reject(e)));
    if (!user) return respond({ error: 'Unauthenticated' }, 401);
    if (user.role !== 'admin') return respond({ error: 'Only administrators can view or restore deleted storage records' }, 403);
    const db = base44.asServiceRole;
    const body = await req.json().catch(() => ({}));
    if (body?.action === 'list') return respond({ success: true, deleted: await list(db) });
    if (body?.action === 'restore') return respond({ success: true, ...(await restore(db, user, body.event_id)) });
    return respond({ error: 'Unsupported recovery operation' }, 400);
  } catch (error) {
    if (error instanceof Fail) return respond({ error: error.message }, error.status);
    return respond({ error: error?.message || 'Storage recovery service error' }, 500);
  }
});
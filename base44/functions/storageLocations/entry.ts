import { createClientFromRequest } from 'npm:@base44/sdk@0.8.44';

/**
 * Storage location management (Storage Mobile E.6). AK staff only (same check as storageMobile).
 * Works on the existing Location records and their existing parent_id hierarchy.
 * Never changes a location's id or qr_code_value, never deletes or merges, never touches
 * totes, inventory quantities, allocations or purchasing.
 *
 * Actions:
 *   tree    {include_archived?}             locations + tote counts
 *   detail  {location_id}                   location, path, children, totes stored there, dependencies
 *   create  {location_area, parent_id?, description?}
 *   update  {location_id, location_area?, parent_id?, description?}   rename / re-parent / describe
 *   archive {location_id}                   only when nothing depends on it
 *   restore {location_id}
 */
const reply = (o, s = 200) => Response.json(o, { status: s });
const HEX = /^[a-fA-F0-9]{24}$/;
const live = (c) => c && c.active !== false && c.status !== 'archived';
const text = (v, max) => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ').slice(0, max) : '');
const lower = (s) => String(s || '').trim().toLowerCase();

// The canonical Unassigned record keeps its legacy system name; staff see "Unassigned".
const shown = (l) => (l.system_key === 'unassigned' || l.location_area === 'UNASSIGNED_SYSTEM' ? 'Unassigned' : l.location_area);
const isSystem = (l) => !!l.system_key || l.location_area === 'UNASSIGNED_SYSTEM';
const view = (l, toteCount) => ({
  id: l.id, location_area: shown(l), system_key: l.system_key || (l.location_area === 'UNASSIGNED_SYSTEM' ? 'unassigned' : null),
  removal_state: l.removal_state || null, removed_at: l.removed_at || null, removed_by: l.removed_by || null, short_code: l.short_code || null, parent_id: l.parent_id || null,
  location_type: l.location_type || null, description: l.description || '', color: l.color || null,
  project_id: l.project_id || null, is_project_storage: !!l.is_project_storage, template_key: l.template_key || null,
  qr_code_value: l.qr_code_value || null, active: l.active !== false, sort_order: l.sort_order || 0,
  ...(toteCount === undefined ? {} : { tote_count: toteCount }),
});

function pathOf(byId, id) {
  const out = []; const seen = new Set(); let cur = id;
  while (cur && !seen.has(cur) && out.length < 20) { seen.add(cur); const l = byId.get(cur); if (!l) break; out.unshift({ id: l.id, name: l.location_area }); cur = l.parent_id; }
  return out;
}

/** True when making `parentId` the parent of `id` would create a loop. */
function makesLoop(byId, id, parentId) {
  let cur = parentId; const seen = new Set();
  while (cur) {
    if (cur === id || seen.has(cur)) return true;
    seen.add(cur);
    cur = byId.get(cur)?.parent_id;
  }
  return false;
}

async function dependencies(db, id) {
  const [children, totes, homes, items, loose] = await Promise.all([
    db.entities.Location.filter({ parent_id: id }),
    db.entities.StorageContainer.filter({ location_id: id }),
    db.entities.StorageContainer.filter({ home_location_id: id }),
    db.entities.InventoryItem.filter({ location_id: id }),
    db.entities.StoredProperty.filter({ location_id: id, status: 'in_storage' }),
  ]);
  return {
    child_locations: children.filter((l) => l.active !== false).length,
    totes: totes.filter(live).length,
    home_for_totes: homes.filter(live).length,
    inventory_items: items.filter((i) => (i.quantity_on_hand || 0) > 0).length,
    loose_contents: loose.length,
  };
}

async function loadAll(db) {
  const all = await db.entities.Location.list('sort_order', 5000);
  return { all, byId: new Map(all.map((l) => [l.id, l])) };
}

function checkName(all, name, parentId, selfId) {
  if (!name) return 'Location name is required';
  const clash = all.find((l) => l.id !== selfId && l.active !== false && (l.parent_id || null) === (parentId || null) && lower(l.location_area) === lower(name));
  return clash ? `"${clash.location_area}" already exists here. Pick a different name or parent.` : null;
}

function checkParent(byId, parentId, selfId) {
  if (parentId === null) return null;
  if (!HEX.test(String(parentId))) return 'Invalid parent location';
  const p = byId.get(parentId);
  if (!p) return 'Parent location not found';
  if (p.removal_state) return 'Parent location has been removed';
  if (p.active === false) return 'Parent location is archived';
  if (selfId && (parentId === selfId || makesLoop(byId, selfId, parentId))) return 'A location cannot be placed inside itself or one of its own sublocations';
  return null;
}

Deno.serve(async (req) => {
  try {
    if (req.method !== 'POST') return reply({ error: 'Method not allowed' }, 405);
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch(() => null);
    if (!user) return reply({ error: 'Unauthenticated' }, 401);
    const db = base44.asServiceRole;
    let staff = user.role === 'admin';
    if (!staff) staff = (await db.entities.TeamMember.filter({ user_id: user.id })).some((m) => m.active !== false && m.is_achtung_kraft_member === true);
    if (!staff) return reply({ error: 'AK staff access required' }, 403);
    const body = await req.json().catch(() => ({}));
    const action = body?.action;

    if (action === 'tree') {
      const [{ all }, containers] = await Promise.all([loadAll(db), db.entities.StorageContainer.list('-updated_date', 5000)]);
      const counts = new Map();
      containers.filter(live).forEach((c) => { if (c.location_id) counts.set(c.location_id, (counts.get(c.location_id) || 0) + 1); });
      const rows = all.filter((l) => body.include_archived || l.active !== false);
      return reply({ success: true, locations: rows.map((l) => view(l, counts.get(l.id) || 0)) });
    }

    const id = body.location_id;
    if (action !== 'create' && !HEX.test(String(id || ''))) return reply({ error: 'Valid location_id required' }, 400);

    if (action === 'detail') {
      const { all, byId } = await loadAll(db);
      const loc = byId.get(id);
      if (!loc) return reply({ error: 'Location not found' }, 404);
      const totes = (await db.entities.StorageContainer.filter({ location_id: id }, 'name', 500)).filter(live);
      const pIds = [...new Set(totes.map((t) => t.project_id).filter(Boolean))];
      const projects = pIds.length ? await db.entities.Project.filter({ id: { $in: pIds } }) : [];
      const cIds = [...new Set([...totes.map((t) => t.client_account_id), ...projects.map((p) => p.client_account_id)].filter(Boolean))];
      const clients = cIds.length ? await db.entities.ClientAccount.filter({ id: { $in: cIds } }) : [];
      const pById = new Map(projects.map((p) => [p.id, p])); const cName = new Map(clients.map((c) => [c.id, c.name]));
      return reply({
        success: true,
        location: view(loc, totes.length),
        path: pathOf(byId, id),
        children: all.filter((l) => l.parent_id === id && l.active !== false).map((l) => view(l)),
        totes: totes.map((t) => ({
          id: t.id, name: t.name, short_code: t.short_code || null, color: t.color || null,
          project_name: pById.get(t.project_id)?.name || null,
          client_name: cName.get(t.client_account_id || pById.get(t.project_id)?.client_account_id) || null,
        })),
        dependencies: await dependencies(db, id),
      });
    }

    if (action === 'create') {
      const { all, byId } = await loadAll(db);
      const name = text(body.location_area, 80);
      const parentId = body.parent_id ? String(body.parent_id) : null;
      const err = checkParent(byId, parentId, null) || checkName(all, name, parentId, null);
      if (err) return reply({ error: err }, 400);
      const created = await db.entities.Location.create({
        location_area: name, parent_id: parentId || undefined, description: text(body.description, 500) || undefined,
        active: true, sort_order: 0,
      });
      // Permanent QR identity is the record id; renaming or moving never changes it.
      const loc = await db.entities.Location.update(created.id, { qr_code_value: `AK_LOCATION:${created.id}` });
      return reply({ success: true, location: view(loc, 0) });
    }

    if (action === 'update') {
      const { all, byId } = await loadAll(db);
      const loc = byId.get(id);
      if (!loc) return reply({ error: 'Location not found' }, 404);
      if (isSystem(loc) && ('location_area' in body || 'parent_id' in body)) return reply({ error: 'System locations cannot be renamed or moved' }, 409);
      if (loc.removal_state) return reply({ error: 'This location has been removed' }, 409);
      const patch = {};
      const parentId = 'parent_id' in body ? (body.parent_id ? String(body.parent_id) : null) : (loc.parent_id || null);
      if ('parent_id' in body) {
        const err = checkParent(byId, parentId, id);
        if (err) return reply({ error: err }, 400);
        if (parentId !== (loc.parent_id || null)) patch.parent_id = parentId;
      }
      const name = 'location_area' in body ? text(body.location_area, 80) : loc.location_area;
      if ('location_area' in body || 'parent_id' in body) {
        const err = checkName(all, name, parentId, id);
        if (err) return reply({ error: err }, 400);
        if (name !== loc.location_area) patch.location_area = name;
      }
      if ('description' in body) patch.description = text(body.description, 500);
      if (!Object.keys(patch).length) return reply({ success: true, location: view(loc), unchanged: true });
      const updated = await db.entities.Location.update(id, patch);
      byId.set(id, updated);
      return reply({ success: true, location: view(updated), path: pathOf(byId, id) });
    }

    if (action === 'archive') {
      const [loc] = await db.entities.Location.filter({ id });
      if (!loc) return reply({ error: 'Location not found' }, 404);
      if (isSystem(loc)) return reply({ error: 'System locations cannot be archived or removed' }, 409);
      const deps = await dependencies(db, id);
      if (Object.values(deps).some((n) => n > 0)) {
        return reply({ error: 'This location is still in use. Move what is stored here first.', dependencies: deps }, 409);
      }
      const updated = await db.entities.Location.update(id, { active: false });
      return reply({ success: true, location: view(updated) });
    }

    if (action === 'restore') {
      const [loc] = await db.entities.Location.filter({ id });
      if (!loc) return reply({ error: 'Location not found' }, 404);
      if (loc.removal_state) return reply({ error: 'Removed locations are not reactivated. Create a new location instead.' }, 409);
      const updated = await db.entities.Location.update(id, { active: true });
      return reply({ success: true, location: view(updated) });
    }

    return reply({ error: 'Unknown action' }, 400);
  } catch (e) {
    return reply({ error: e?.message || 'Storage location service error' }, 500);
  }
});
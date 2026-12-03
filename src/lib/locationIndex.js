/**
 * Read-only view of the existing Location hierarchy (Location.parent_id).
 * Cycle-safe: a location caught in a parent loop or pointing at a missing parent is shown at the top level.
 */
/** Readable sticker id: the location's own short code, else a stable tag derived from its permanent record id. */
export const locationLabelId = (l) => l.short_code || `LOC-${String(l.id).slice(-6).toUpperCase()}`;

const byOrder = (a, b) => (a.sort_order || 0) - (b.sort_order || 0)
  || String(a.location_area || '').localeCompare(String(b.location_area || ''));

export function buildLocationIndex(locations = []) {
  const byId = new Map(locations.map((l) => [l.id, l]));
  const children = new Map();
  const roots = [];
  locations.forEach((l) => {
    const p = l.parent_id;
    if (p && p !== l.id && byId.has(p)) children.set(p, [...(children.get(p) || []), l]);
    else roots.push(l);
  });
  // Anything not reachable from a root sits in a parent loop: surface it at the top level.
  const reached = new Set();
  const walk = (l) => { if (reached.has(l.id)) return; reached.add(l.id); (children.get(l.id) || []).forEach(walk); };
  roots.forEach(walk);
  locations.forEach((l) => { if (!reached.has(l.id)) { roots.push(l); walk(l); } });
  roots.sort(byOrder);
  children.forEach((a) => a.sort(byOrder));

  const cache = new Map();
  const pathOf = (id) => {
    if (cache.has(id)) return cache.get(id);
    const out = []; const seen = new Set(); let cur = id;
    while (cur && !seen.has(cur) && out.length < 20) {
      seen.add(cur);
      const l = byId.get(cur);
      if (!l) break;
      out.unshift(l.location_area || 'Unnamed');
      cur = l.parent_id;
    }
    cache.set(id, out);
    return out;
  };
  return {
    byId,
    roots,
    childrenOf: (id) => children.get(id) || [],
    pathOf,
    pathText: (id) => pathOf(id).join(' / '),
    parentText: (id) => pathOf(id).slice(0, -1).join(' / '),
  };
}
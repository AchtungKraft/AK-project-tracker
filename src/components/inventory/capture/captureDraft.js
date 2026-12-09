/**
 * Temporary capture draft for one user and one tote, kept in this browser only.
 * Holds already-uploaded private file references (never photo data) plus mode, name and the
 * save keys, so a recovered save reuses the same keys and the server never duplicates anything.
 */
const PREFIX = 'ak_capture_draft:';
const VERSION = 1;
const TTL = 7 * 24 * 3600 * 1000;

export const draftKey = (userId, containerId) => (userId && containerId ? `${PREFIX}${userId}:${containerId}` : null);

const hasWork = (d) => (d.photos?.length || 0) > 0 || !!(d.name || '').trim() || !!String(d.quantity??'').trim() || !!(d.description||'').trim() || !!(d.notes||'').trim();

export function readDraft(store, userId, containerId, now = Date.now()) {
  const k = draftKey(userId, containerId);
  if (!k || !store) return null;
  let d = null;
  try { d = JSON.parse(store.getItem(k) || 'null'); } catch { d = null; }
  if (!d) return null;
  const valid = d.v === VERSION && d.userId === userId && d.containerId === containerId && now - (d.savedAt || 0) <= TTL;
  const photos = valid && Array.isArray(d.photos) ? d.photos.filter((p) => p && typeof p.key === 'string' && typeof p.uri === 'string') : [];
  const draft = { ...d, photos };
  if (!valid || !hasWork(draft)) { store.removeItem(k); return null; }
  return draft;
}

/** Writes (or removes, when there is nothing unsaved) the draft. Returns false if storage refused it. */
export function writeDraft(store, userId, containerId, data, now = Date.now()) {
  const k = draftKey(userId, containerId);
  if (!k || !store) return false;
  const photos = (data.photos || []).filter((p) => p?.uri).map((p) => ({
    key: p.key, uri: p.uri, thumbUri: p.thumbUri || null, ocr: p.ocr === true,
    meta: { name: p.meta?.name || null, type: p.meta?.type || null, size: p.meta?.size || null },
  }));
  const draft = { v: VERSION, userId, containerId, savedAt: now, mode: data.mode, name: data.name || '', featuredKey: data.featuredKey||'', quantity: data.quantity??'', description: data.description||'', notes: data.notes||'', itemKey: data.itemKey, batchId: data.batchId, photos };
  try {
    if (!hasWork(draft)) store.removeItem(k); else store.setItem(k, JSON.stringify(draft));
    return true;
  } catch {
    return false;
  }
}

export function clearDraft(store, userId, containerId) {
  const k = draftKey(userId, containerId);
  if (k && store) store.removeItem(k);
}
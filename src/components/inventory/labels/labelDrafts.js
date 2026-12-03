// Print drafts: what one label will print, plus what is saved on its record.
// Saved record: the tote (container_id) once activated, otherwise the unused label (label_id).
// Opening or cancelling a print never saves; pendingChanges() is saved explicitly or right before printing.

export const GENERAL_FALLBACK = { id: null, key: 'general', name: 'General Storage', color: '#6b7280' };

/** A tote keeps its saved category (and current color) even if that category is now inactive. */
export function resolveCategory(categories, id) {
  const all = categories || [];
  return (id && all.find(c => c.id === id)) || all.find(c => c.key === 'general') || GENERAL_FALLBACK;
}

export function draftFromContainer(c) {
  return {
    key: c.id, container_id: c.id, label_id: null, short_code: c.short_code || '',
    qr_code_value: c.qr_code_value || '', container_type: c.container_type,
    saved_name: c.name || '', name: c.name || '',
    saved_category_id: c.storage_category_id || null, category_id: c.storage_category_id || null,
  };
}

/** Unused label: its own saved name/category. Activated label (from a batch): the tote's current values. */
export function draftFromReserved(l) {
  return {
    key: l.id, container_id: l.container_id || null, label_id: l.container_id ? null : l.id,
    short_code: l.short_code, qr_code_value: l.qr_code_value, container_type: l.container_type,
    saved_name: l.name || '', name: l.name || '',
    saved_category_id: l.storage_category_id || null, category_id: l.storage_category_id || null,
  };
}

export const toPrintLabel = (d, categories) => ({
  name: d.name, short_code: d.short_code, qr_code_value: d.qr_code_value,
  category: resolveCategory(categories, d.category_id),
});

export const isEdited = (d) => (d.container_id || d.label_id) &&
  (d.name.trim() !== d.saved_name || d.category_id !== d.saved_category_id);

export function pendingChanges(drafts) {
  return drafts.filter(isEdited).map(d => {
    const item = d.container_id ? { container_id: d.container_id } : { label_id: d.label_id };
    if (d.name.trim() !== d.saved_name) item.name = d.name.trim();
    if (d.category_id !== d.saved_category_id) item.storage_category_id = d.category_id;
    return item;
  });
}

/** After a successful save, the saved values become the new baseline. */
export function markSaved(drafts, saved) {
  const byId = new Map(saved.map(s => [s.id, s]));
  return drafts.map(d => {
    const s = byId.get(d.label_id) || byId.get(d.container_id);
    return s ? { ...d, name: s.name, saved_name: s.name,
      category_id: s.storage_category_id || null, saved_category_id: s.storage_category_id || null } : d;
  });
}
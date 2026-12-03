/** Splits previewed items into eligible and protected (any server blocker). */
export function splitSelection(entryPreviews) {
  const eligible = entryPreviews.filter((e) => !e.blockers?.length);
  const blocked = entryPreviews.filter((e) => e.blockers?.length);
  return { eligible, blocked };
}

/**
 * Runs the canonical storageDeletion calls for a Contents selection, one by one.
 * api: { deletePhotos, deleteContent } from storageDeletionApi.
 * Each call has a stable key derived from opKey, so a retry resumes instead of repeating.
 * Returns { photos, entries, failed: { name, error } | null }.
 */
export async function runSelectionDelete({ api, toteId, photoIds, entries, photoMode, opKey }) {
  const done = { photos: 0, entries: 0, failed: null };
  if (photoIds.length) {
    try { done.photos = (await api.deletePhotos(toteId, photoIds, `${opKey}p`)).deleted_photos || 0; }
    catch (e) { done.failed = { name: `${photoIds.length} unsorted photo${photoIds.length === 1 ? '' : 's'}`, error: e.message }; return done; }
  }
  for (const [i, e] of entries.entries()) {
    try { await api.deleteContent(toteId, e.id, photoMode, `${opKey}c${i}`); done.entries += 1; }
    catch (err) { done.failed = { name: e.name, error: err.message }; return done; }
  }
  return done;
}
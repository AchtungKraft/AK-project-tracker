import { base44 } from "@/api/base44Client";

/** Storage soft deletion. Records and files are kept; the server decides what is allowed. */
const call = async (payload) => {
  let res;
  try {
    res = await base44.functions.invoke('storageDeletion', payload);
  } catch (e) {
    const d = e?.response?.data;
    throw Object.assign(new Error(d?.error || e.message || 'Deletion service unavailable'), { code: d?.code || null, preview: d?.preview || null });
  }
  const data = res?.data || res;
  if (!data?.success) throw Object.assign(new Error(data?.error || 'Deletion service unavailable'), { code: data?.code || null });
  return data;
};

export const fetchDeletionPreview = async (containerId, target, extra = {}) =>
  (await call({ action: 'preview', container_id: containerId, target, ...extra })).preview;

export const deletePhotos = (containerId, photoIds, opKey) =>
  call({ action: 'delete_photos', container_id: containerId, photo_ids: photoIds, op_key: opKey });

export const deleteContent = (containerId, entryId, photoMode, opKey) =>
  call({ action: 'delete_content', container_id: containerId, entry_id: entryId, photo_mode: photoMode, op_key: opKey });

export const deleteContainer = (containerId, confirmCode, opKey) =>
  call({ action: 'delete_container', container_id: containerId, confirm_code: confirmCode, op_key: opKey });
import { base44 } from "@/api/base44Client";

/** Appends recognized text to the item's notes. Existing staff notes are kept as they are. */
export async function appendToItemNotes(photo, text) {
  const add = text.trim();
  if (!add) throw new Error('No text to add');
  const current = (photo.group_notes || '').trim();
  if (current.includes(add)) return { success: true };
  const notes = (current ? `${current}\n${add}` : add).slice(0, 1200);
  const res = await base44.functions.invoke('storageProperty', {
    action: 'update_group', container_id: photo.tote_id, property_id: photo.group_id, notes,
  });
  const data = res?.data || res;
  if (!data?.success) throw new Error(data?.error || 'Notes were not saved');
  return data;
}
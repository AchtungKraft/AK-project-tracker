import { base44 } from "@/api/base44Client";

/** Text recognition for tote photos. Only explicitly selected photos are ever sent. */
const call = async (payload) => {
  const res = await base44.functions.invoke('storagePhotoOcr', payload);
  const data = res?.data || res;
  if (!data?.success) throw new Error(data?.error || 'Text recognition unavailable');
  return data;
};

export const requestPhotoText = (photoIds) => call({ action: 'request', photo_ids: photoIds });
export const correctPhotoText = (photoId, text) => call({ action: 'correct', photo_id: photoId, text });

export const OCR_LABEL = {
  not_requested: 'Not requested', pending: 'Waiting', processing: 'Reading text…',
  complete: 'Text found', no_text: 'No text found', failed: 'Failed',
};
export const ocrBusy = (s) => s === 'pending' || s === 'processing';
export const partsSearchUrl = (value) => `/partstracker?tab=parts-master&q=${encodeURIComponent(value)}`;

export async function copyText(text) {
  await navigator.clipboard.writeText(text);
}
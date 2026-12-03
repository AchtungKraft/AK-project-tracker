import { base44 } from "@/api/base44Client";

/** Recently Deleted (administrators). The server validates every restore. */
const call = async (payload) => {
  let res;
  try {
    res = await base44.functions.invoke('storageDeletionRecovery', payload);
  } catch (e) {
    throw new Error(e?.response?.data?.error || e.message || 'Recovery service unavailable');
  }
  const data = res?.data || res;
  if (!data?.success) throw new Error(data?.error || 'Recovery service unavailable');
  return data;
};

export const listDeleted = async () => (await call({ action: 'list' })).deleted;

export const restoreDeleted = (eventId) => call({ action: 'restore', event_id: eventId });
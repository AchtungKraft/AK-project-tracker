import { useCallback, useState } from "react";
import { useAuth } from "@/lib/AuthContext";
import { clearDraft, readDraft, writeDraft } from "./captureDraft";

const ls = () => (typeof localStorage !== 'undefined' ? localStorage : null);

/**
 * Draft for this user + tote. Until an existing draft is recovered or discarded, nothing is
 * written, so an unanswered recovery prompt can never be overwritten.
 */
export function useCaptureDraft(containerId, enabled) {
  const { user } = useAuth();
  const userId = user?.id;
  const [pending, setPending] = useState(() => (enabled ? readDraft(ls(), userId, containerId) : null));
  const [resolved, setResolved] = useState(() => !pending);

  const save = useCallback((data) => {
    if (enabled && resolved) writeDraft(ls(), userId, containerId, data);
  }, [enabled, resolved, userId, containerId]);
  const clear = useCallback(() => { if (enabled) clearDraft(ls(), userId, containerId); }, [enabled, userId, containerId]);
  const resolve = useCallback(() => { setPending(null); setResolved(true); }, []);

  return { pending, resolved, save, clear, resolve };
}

/** True when an interrupted capture can be resumed for this tote (used for the button label). */
export function useHasCaptureDraft(containerId) {
  const { user } = useAuth();
  return !!readDraft(ls(), user?.id, containerId);
}
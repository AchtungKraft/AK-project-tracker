import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";

/**
 * Which documented item is open. Storage Mobile keeps it in the URL (?item=) so browser Back closes
 * it and links open it. The desktop tote workspace lives inside other pages, so it keeps it in state.
 */
export function useItemDetailRoute(mode = 'url') {
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const [local, setLocal] = useState(null); // { id, seed, action }
  const urlId = params.get('item');
  const closing = useRef(null);
  useEffect(() => { if (!urlId) closing.current = null; }, [urlId]); // the same item can be reopened later

  const openItem = useCallback((id, seed, action = null) => {
    if (mode === 'state') { setLocal({ id, seed, action }); return; }
    const next = new URLSearchParams(params); next.set('item', id); next.delete('do');
    navigate({ search: next.toString() }, { state: { fromTote: true, seed, action } });
  }, [mode, params, navigate]);

  const closeItem = useCallback(() => {
    if (mode === 'state') { setLocal(null); return; }
    if (closing.current === urlId) return; // Back tapped twice, or the item also left the tote
    closing.current = urlId;
    if (location.state?.fromTote || location.state?.fromContents) { navigate(-1); return; }
    const next = new URLSearchParams(params); next.delete('item');
    setParams(next, { replace: true });
  }, [mode, urlId, location.state, navigate, params, setParams]);

  if (mode === 'state') return { itemId: local?.id || null, seed: local?.seed, action: local?.action, openItem, closeItem };
  return { itemId: urlId, seed: location.state?.seed, action: location.state?.action, openItem, closeItem };
}
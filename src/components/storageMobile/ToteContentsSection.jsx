import { useEffect, useState } from "react";
import { useLocalPreference } from "@/components/inventory/photos/useLocalPreference";
import TotePhotoSection from "@/components/inventory/photos/TotePhotoSection";
import ToteModeTabs from "./contents/ToteModeTabs";
import ToteContentsView from "./contents/ToteContentsView";
import EntryDetailSheet from "./entry/EntryDetailSheet";
import ContentMoveHistory from "./ContentMoveHistory";
import { useItemDetailRoute } from "./useItemDetailRoute";

/**
 * Contents (default) and Photos share one tote view on Storage Mobile and the desktop workspace.
 * A mode stays mounted once visited, so switching back keeps its filter, selection and scroll.
 * routing: 'url' (Storage Mobile, ?item=) or 'state' (desktop workspace). detail: 'screen' or 'drawer'.
 */
export default function ToteContentsSection({ tote, routing = 'url', detail = 'screen' }) {
  const [mode, setMode] = useLocalPreference('ak_storage_tote_mode', 'contents', ['contents', 'photos']);
  const [visited, setVisited] = useState(() => new Set([mode]));
  const { itemId, seed, action, openItem, closeItem } = useItemDetailRoute(routing);

  const changeMode = (m) => { setMode(m); setVisited((v) => new Set(v).add(m)); };
  // ?view=photos (e.g. a photo-text search hit on an unsorted photo) opens Photos mode.
  useEffect(() => {
    if (routing === 'url' && new URLSearchParams(window.location.search).get('view') === 'photos') changeMode('photos');
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <section className="space-y-2" aria-label="Tote contents">
      <ToteModeTabs mode={mode} onMode={changeMode} />
      {visited.has('contents') && <div hidden={mode !== 'contents'}><ToteContentsView tote={tote} onOpenItem={openItem} /></div>}
      {visited.has('photos') && <div hidden={mode !== 'photos'}><TotePhotoSection container={tote} onOpenItem={openItem} /></div>}
      <ContentMoveHistory containerId={tote.id} />
      {itemId && (
        <EntryDetailSheet key={itemId} tote={tote} itemId={itemId} seed={seed} initialAction={action}
          onClose={closeItem} variant={detail} />
      )}
    </section>
  );
}
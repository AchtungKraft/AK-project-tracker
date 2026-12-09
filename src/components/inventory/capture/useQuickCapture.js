import { useCallback, useEffect, useRef, useState } from "react";
import { saveQuickCapturePhoto, saveCapturedItem, signCapturePreview, uploadCaptureFiles } from "@/lib/quickCaptureUpload";
import { makeStorageThumbnail } from "@/lib/storageThumbnail";
import { logCapture, shortKey } from "@/lib/captureDiagnostics";

const newKey = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`).replace(/[^a-zA-Z0-9_-]/g, '');
const CONCURRENCY = 3;
const LOCKED = ['saving', 'saved'];

/** Runs `fn` over `list` with a few uploads in flight at once. */
async function pool(list, fn) {
  const queue = [...list];
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, queue.length) }, async () => {
    while (queue.length) await fn(queue.shift());
  }));
}

/**
 * Local capture queue for one tote.
 * Each new photo is processed once: a small preview is made (one photo at a time, so large
 * iPhone images never pile up in memory; the full-size original is never drawn on screen), then
 * the original and preview upload in the background. Saving only registers what is uploaded.
 * Finished uploads are cached per photo, so retries and recovered drafts never upload twice, and
 * the stable item/capture keys mean the server never creates duplicates.
 */
export function useQuickCapture(containerId) {
  const [items, setItems] = useState([]);
  const [saving, setSaving] = useState(false);
  const caches = useRef(new Map());
  const batchId = useRef(newKey());
  const itemKey = useRef(newKey());
  const savingRef = useRef(false);
  const chain = useRef(Promise.resolve());
  const alive = useRef(true);
  const itemsRef = useRef(items);
  itemsRef.current = items;

  useEffect(() => () => { alive.current = false; itemsRef.current.forEach(i => i.preview && URL.revokeObjectURL(i.preview)); }, []);

  /** p may be a function of the current item (returns a partial patch). */
  const patch = (key, p) => setItems(list => list.map(i => (i.key === key ? { ...i, ...(typeof p === 'function' ? p(i) : p) } : i)));
  const cacheFor = (key) => { if (!caches.current.has(key)) caches.current.set(key, {}); return caches.current.get(key); };

  /** Uploads one photo once; concurrent callers share the same upload. */
  const startUpload = (item) => {
    const c = cacheFor(item.key);
    if (c.uri && c.thumbUri !== undefined) return Promise.resolve({ uri: c.uri, thumbUri: c.thumbUri });
    if (!c.upload) {
      c.upload = (async () => {
        await c.processed;
        const t0 = Date.now();
        logCapture('upload_started', { photo: shortKey(item.key), size: item.meta?.size });
        try {
          const files = await uploadCaptureFiles({ item, cache: c });
          logCapture('upload_completed', { photo: shortKey(item.key), ms: Date.now() - t0 });
          return files;
        } catch (e) {
          logCapture('upload_failed', { photo: shortKey(item.key), ms: Date.now() - t0, status: e.status || null, error: e.message });
          throw e;
        } finally { c.upload = null; }
      })();
    }
    return c.upload;
  };

  /** Background upload right after processing. Only touches the status if no save took over. */
  const background = (item) => {
    if (!alive.current || !caches.current.has(item.key)) return;
    patch(item.key, (i) => (i.status === 'pending' || i.status === 'failed' ? { status: 'uploading', error: null } : {}));
    startUpload(item).then(
      () => patch(item.key, (i) => (i.status === 'uploading' && !savingRef.current ? { status: 'uploaded' } : {})),
      (e) => patch(item.key, (i) => (i.status === 'uploading' && !savingRef.current ? { status: 'failed', error: e.message } : {})),
    );
  };

  /** `opts.ocr` flags only these new photos for text recognition (Capture Part Number / Text). */
  const addFiles = useCallback((fileList, opts) => {
    const files = Array.from(fileList || []).filter(f => f.type?.startsWith('image/') || /\.(heic|heif)$/i.test(f.name || ''));
    if (!files.length) return 0;
    const added = files.map(file => ({
      key: newKey(), batchId: batchId.current, file, meta: { name: file.name, type: file.type, size: file.size },
      preview: null, status: 'processing', error: null, ocr: opts?.ocr === true,
    }));
    setItems(list => [...list, ...added]);
    added.forEach((item) => {
      const c = cacheFor(item.key);
      c.processed = chain.current = chain.current.then(async () => {
        if (!alive.current || !caches.current.has(item.key)) return;
        const t0 = Date.now();
        logCapture('processing_started', { photo: shortKey(item.key), size: item.meta.size, type: item.meta.type || 'unknown' });
        const thumb = await makeStorageThumbnail(item.file);
        c.thumbFile = thumb;
        const preview = thumb && alive.current ? URL.createObjectURL(thumb) : null;
        patch(item.key, (i) => ({ preview, ...(i.status === 'processing' ? { status: 'pending' } : {}) }));
        logCapture('processing_completed', { photo: shortKey(item.key), ms: Date.now() - t0, preview: !!thumb });
      });
      c.processed.then(() => background(item));
    });
    return added.length;
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const remove = useCallback((key) => {
    setItems(list => {
      const it = list.find(i => i.key === key);
      if (!it || LOCKED.includes(it.status)) return list;
      if (it.preview) URL.revokeObjectURL(it.preview);
      caches.current.delete(key);
      return list.filter(i => i.key !== key);
    });
  }, []);

  /** Retries one failed photo's upload without saving. */
  const retry = useCallback((key) => {
    const it = itemsRef.current.find(i => i.key === key);
    if (it?.status === 'failed' && !savingRef.current) background(it);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /** Flags (or unflags) one queued photo for text recognition. */
  const toggleOcr = useCallback((key) => {
    setItems(list => list.map(i => (i.key === key && !LOCKED.includes(i.status) ? { ...i, ocr: !i.ocr } : i)));
  }, []);

  /** Restores photos from an interrupted session; they are already uploaded, so nothing uploads again. */
  const restore = useCallback((draft) => {
    if (draft.itemKey) itemKey.current = draft.itemKey;
    if (draft.batchId) batchId.current = draft.batchId;
    const restored = draft.photos.map((p) => {
      caches.current.set(p.key, { uri: p.uri, thumbUri: p.thumbUri ?? null, processed: Promise.resolve() });
      return { key: p.key, batchId: batchId.current, file: null, meta: p.meta || {}, preview: null, status: 'uploaded', error: null, ocr: !!p.ocr };
    });
    setItems(list => [...list.filter(i => !restored.some(r => r.key === i.key)), ...restored]);
    restored.forEach((r) => {
      const c = caches.current.get(r.key);
      signCapturePreview(c.thumbUri || c.uri).then((url) => url && patch(r.key, { preview: url })).catch(() => {});
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /** Unsaved photos with their uploaded references, for the temporary draft. */
  const draftState = useCallback(() => ({
    itemKey: itemKey.current, batchId: batchId.current,
    photos: itemsRef.current.filter(i => i.status !== 'saved').map(i => {
      const c = caches.current.get(i.key) || {};
      return { key: i.key, uri: c.uri, thumbUri: c.thumbUri, ocr: i.ocr, meta: i.meta };
    }).filter(p => p.uri),
  }), []);

  const clearSaved = () => setItems(list => list.filter(i => {
    if (i.status !== 'saved') return true;
    if (i.preview) URL.revokeObjectURL(i.preview);
    caches.current.delete(i.key); return false;
  }));

  const guard = async (fn) => {
    if (savingRef.current) return null;
    savingRef.current = true; setSaving(true);
    try { return await fn(); } finally { savingRef.current = false; setSaving(false); }
  };

  const unsavedQueue = () => itemsRef.current.filter(i => !LOCKED.includes(i.status));

  /** Quick Photos: each photo is saved to the tote on its own as soon as it is uploaded. */
  const saveAll = useCallback(() => guard(async () => {
    const queue = unsavedQueue();
    let saved = 0, failed = 0;
    const ids = [];
    await pool(queue, async (item) => {
      patch(item.key, (i) => (i.status === 'uploaded' ? {} : { status: 'uploading', error: null }));
      try {
        const files = await startUpload(item);
        patch(item.key, { status: 'saving' });
        const photo = await saveQuickCapturePhoto({ item, files, containerId });
        if (photo?.id) ids.push(photo.id);
        patch(item.key, { status: 'saved' }); saved++;
      } catch (e) {
        patch(item.key, { status: 'failed', error: e.message }); failed++;
      }
    });
    clearSaved();
    batchId.current = newKey();
    return { saved, failed, ids };
  }), [containerId]); // eslint-disable-line react-hooks/exhaustive-deps

  /**
   * New Item / Add to Item: waits for every photo to upload, then one server step creates the item
   * and attaches them all. A retry reuses the same item key and finished uploads.
   */
  const saveItem = useCallback(({ name, propertyId, details } = {}) => guard(async () => {
    const queue = unsavedQueue();
    if (!queue.length) return { saved: 0, failed: 0 };
    const uploads = [];
    let failed = 0;
    await pool(queue, async (item) => {
      patch(item.key, (i) => (i.status === 'uploaded' ? {} : { status: 'uploading', error: null }));
      try {
        uploads.push({ item, files: await startUpload(item) });
        patch(item.key, { status: 'uploaded' });
      } catch (e) {
        patch(item.key, { status: 'failed', error: e.message }); failed++;
      }
    });
    if (failed) return { saved: 0, failed, stage: 'upload' };
    queue.forEach(i => patch(i.key, { status: 'saving' }));
    try {
      const order = new Map(queue.map((i, n) => [i.key, n]));
      uploads.sort((a, b) => order.get(a.item.key) - order.get(b.item.key));
      const result = await saveCapturedItem({ containerId, itemKey: itemKey.current, propertyId, name, details, batchId: batchId.current, uploads });
      queue.forEach(i => patch(i.key, { status: 'saved' }));
      clearSaved();
      itemKey.current = newKey(); batchId.current = newKey();
      return { saved: queue.length, failed: 0, item: result.item };
    } catch (e) {
      queue.forEach(i => patch(i.key, { status: 'failed', error: e.message }));
      return { saved: 0, failed: queue.length, stage: 'register', error: e.message };
    }
  }), [containerId]); // eslint-disable-line react-hooks/exhaustive-deps

  const unsaved = items.filter(i => i.status !== 'saved').length;
  const ocrCount = items.filter(i => i.ocr && i.status !== 'saved').length;
  return { items, saving, unsaved, ocrCount, addFiles, remove, retry, toggleOcr, restore, draftState, saveAll, saveItem };
}
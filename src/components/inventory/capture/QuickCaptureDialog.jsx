import { useCallback, useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { toast } from "@/lib/notify";
import { holdLayout } from "@/lib/captureLayoutLock";
import { endCaptureSession, logCapture, readCaptureLog } from "@/lib/captureDiagnostics";
import { useLocalPreference } from "@/components/inventory/photos/useLocalPreference";
import { useQuickCapture } from "./useQuickCapture";
import { useCaptureDraft } from "./useCaptureDraft";
import { useCaptureLifecycleLog } from "./useCaptureLifecycleLog";
import CaptureModeTabs from "./CaptureModeTabs";
import CaptureSourceButtons from "./CaptureSourceButtons";
import CaptureQueue from "./CaptureQueue";
import CaptureFooter from "./CaptureFooter";
import DraftRecoveryPrompt from "./DraftRecoveryPrompt";

const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

/**
 * Camera-first capture for one tote.
 * Quick Photos: saved as unsorted photos. New Item: saved together as one item (Save Item & Next keeps going).
 * With `target` ({id, name}) the photos are added to that existing item in one step.
 * The session survives camera round trips: the page layout is held, dismissals while the native
 * picker is open are ignored, and unsaved uploaded photos are kept as a draft for this user + tote.
 */
export default function QuickCaptureDialog({ container, onClose, target }) {
  const qc = useQueryClient();
  const { items, saving, unsaved, ocrCount, addFiles, remove, retry, toggleOcr, restore, draftState, saveAll, saveItem } = useQuickCapture(container.id);
  const [pref, setPref] = useLocalPreference('ak_capture_mode', 'quick', ['quick', 'item']);
  const mode = target ? 'existing' : pref;
  const [name, setName] = useState('');
  const [sessionItems, setSessionItems] = useState(0);
  const draft = useCaptureDraft(container.id, !target);
  useCaptureLifecycleLog({ container: container.id, mode });
  const closedRef = useRef(false);
  const pickingRef = useRef(false);
  const failed = items.filter(i => i.status === 'failed').length;
  const tote = container.short_code || container.name;
  const dirty = unsaved > 0 || (mode === 'item' && !!name.trim());

  useEffect(() => holdLayout(), []);
  useEffect(() => () => { if (!closedRef.current) endCaptureSession('unmounted_without_close'); }, []);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  // Keep the temporary draft current (uploaded photo references, mode, name, save keys).
  useEffect(() => { draft.save({ mode, name, ...draftState() }); }, [items, name, mode, draft.save, draftState]); // eslint-disable-line react-hooks/exhaustive-deps

  // Safety net for pickers that report neither a file nor a cancel.
  useEffect(() => {
    let t = null;
    const onFocus = () => { clearTimeout(t); t = setTimeout(() => { pickingRef.current = false; }, 2000); };
    window.addEventListener('focus', onFocus);
    return () => { clearTimeout(t); window.removeEventListener('focus', onFocus); };
  }, []);

  const onPickStart = useCallback((source) => { pickingRef.current = true; logCapture('camera_launched', { source }); }, []);
  const onPickEnd = useCallback((source, count, files = []) => {
    pickingRef.current = false;
    logCapture(count ? 'file_selected' : 'picker_cancelled', { source, count, sizes: files.map(f => f.size), types: files.map(f => f.type || 'unknown') });
  }, []);

  const closeWith = (reason, { clear = true } = {}) => {
    closedRef.current = true;
    if (clear && draft.resolved) draft.clear();
    endCaptureSession(reason);
    onClose();
  };

  // Refresh in the background so the next capture never waits on it.
  const refresh = () => {
    ['storagePhotoGrid', 'storageUnsortedPhotos', 'storedPropertyContainer', 'storageMobileContainer', 'storageLastOrganize']
      .forEach((k) => qc.invalidateQueries({ queryKey: [k, container.id] }));
    qc.invalidateQueries({ queryKey: ['storageMobileSearch'] });
  };

  const run = async (keepOpen) => {
    if (mode === 'quick') {
      const r = await saveAll();
      if (!r) return;
      logCapture(r.failed ? 'save_failed' : 'save_completed', { mode, saved: r.saved, failed: r.failed, keepOpen });
      if (r.saved) refresh();
      if (r.failed) return toast.error(`${r.failed} photo${r.failed === 1 ? '' : 's'} failed. ${r.saved} saved. Tap Retry Failed to try again.`);
      if (r.saved) toast.success(`${plural(r.saved, 'photo')} saved to ${tote}`);
      if (!keepOpen) closeWith('saved_done');
      return;
    }
    const r = await saveItem({ name: mode === 'item' ? name.trim() : undefined, propertyId: target?.id });
    if (!r) return;
    logCapture(r.failed ? 'save_failed' : 'save_completed', { mode, saved: r.saved, failed: r.failed, stage: r.stage || null, keepOpen });
    if (r.failed) {
      return toast.error(r.stage === 'upload'
        ? `${plural(r.failed, 'photo')} did not upload. Nothing was saved yet. Tap Retry.`
        : `Item was not saved: ${r.error}. Tap Retry. Photos will not be duplicated.`);
    }
    refresh();
    if (mode === 'existing') { toast.success(`Added ${plural(r.saved, 'photo')} to ${target.name}`); return closeWith('added_to_item'); }
    toast.success(`Saved ${r.item?.name || 'item'} · ${plural(r.saved, 'photo')}`);
    setSessionItems((n) => n + 1);
    setName('');
    if (!keepOpen) closeWith('saved_done');
  };

  const cancel = (source = 'cancel_button') => {
    if (saving) return;
    if (dirty && !window.confirm(unsaved ? `Discard ${plural(unsaved, 'unsaved photo')}?` : 'Discard this unsaved item?')) {
      logCapture('discard_declined', { source });
      return;
    }
    closeWith(dirty ? `discard_confirmed:${source}` : source);
  };

  // A native camera/library round trip must never read as "close the dialog".
  const onOpenChange = (o) => {
    if (o) return;
    if (pickingRef.current) { logCapture('dismiss_blocked', { reason: 'picker_open' }); return; }
    cancel('dialog_dismiss');
  };

  const recover = () => {
    const d = draft.pending;
    restore(d);
    if (!target && ['quick', 'item'].includes(d.mode)) setPref(d.mode);
    setName(d.name || '');
    draft.resolve();
    logCapture('draft_recovered', { photos: d.photos.length, mode: d.mode });
  };
  const discardDraft = () => {
    if (!window.confirm('Discard the interrupted capture? Its photos were never saved to the tote.')) return;
    logCapture('draft_discarded', { photos: draft.pending.photos.length });
    draft.clear();
    draft.resolve();
  };

  const copyDiagnostics = async () => {
    await navigator.clipboard.writeText(JSON.stringify(readCaptureLog(), null, 1));
    toast.success('Capture diagnostics copied');
  };

  const blocked = saving || !!draft.pending;
  const title = mode === 'existing' ? 'Add Photos' : 'Capture';
  const subtitle = mode === 'existing' ? `Adding to ${target.name}` : mode === 'item' ? `${tote} · photos of one item, saved together` : `${tote} · saved as unsorted, no details needed`;

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="bg-gray-950 border-gray-800 text-white max-w-lg w-[calc(100vw-1rem)] max-h-[95vh] overflow-y-auto"
        onInteractOutside={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle className="text-left">{title}</DialogTitle>
          <p className="text-xs text-gray-400 text-left">{subtitle}</p>
        </DialogHeader>
        {draft.pending && <DraftRecoveryPrompt draft={draft.pending} busy={saving} onRecover={recover} onDiscard={discardDraft} />}
        {!target && <CaptureModeTabs mode={mode} onChange={setPref} disabled={blocked || items.length > 0} />}
        {mode === 'item' && (
          <Input value={name} onChange={(e) => setName(e.target.value)} disabled={blocked} maxLength={150}
            placeholder="Item name (optional)" enterKeyHint="done" className="h-12 bg-gray-900 border-gray-700 text-base" />
        )}
        <CaptureSourceButtons onFiles={addFiles} onPickStart={onPickStart} onPickEnd={onPickEnd} disabled={blocked}
          takeLabel={mode === 'item' && items.length ? 'Take Another Photo' : 'Take Photo'} />
        <CaptureQueue items={items} saving={saving} onRemove={remove} onToggleOcr={toggleOcr} onRetry={retry} ocrCount={ocrCount}
          emptyText={mode === 'item' ? 'Take one or more photos of this item.' : 'No photos yet. Take a photo or add from the library.'} />
        <CaptureFooter mode={mode} saving={saving} unsaved={draft.pending ? 0 : unsaved} failed={failed} onSave={run} onCancel={() => cancel()} sessionCount={sessionItems} />
        <button type="button" onClick={copyDiagnostics} className="text-[11px] text-gray-600 underline justify-self-center">Copy capture diagnostics</button>
      </DialogContent>
    </Dialog>
  );
}
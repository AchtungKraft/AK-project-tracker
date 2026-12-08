// E.8.1: capture session preservation (layout hold, temporary draft, diagnostics).
import assert from 'node:assert/strict';
import { test } from 'node:test';

class MemStore {
  constructor() { this.m = new Map(); this.full = false; }
  getItem(k) { return this.m.has(k) ? this.m.get(k) : null; }
  setItem(k, v) { if (this.full) throw new Error('QuotaExceededError'); this.m.set(k, String(v)); }
  removeItem(k) { this.m.delete(k); }
}
globalThis.localStorage = new MemStore();

const { holdLayout, isLayoutHeld, onLayoutRelease } = await import('../lib/captureLayoutLock.js');
const { readDraft, writeDraft, clearDraft, draftKey } = await import('../components/inventory/capture/captureDraft.js');
const diag = await import('../lib/captureDiagnostics.js');

test('layout hold: nested holds release once, listeners fire on last release only', () => {
  let fired = 0;
  const off = onLayoutRelease(() => fired++);
  const a = holdLayout(); const b = holdLayout();
  assert.equal(isLayoutHeld(), true);
  a(); a(); // double release is harmless
  assert.equal(isLayoutHeld(), true);
  assert.equal(fired, 0);
  b();
  assert.equal(isLayoutHeld(), false);
  assert.equal(fired, 1);
  off();
});

const photo = (key, extra = {}) => ({ key, uri: `private/${key}.jpg`, thumbUri: `private/${key}-t.jpg`, ocr: false, meta: { name: 'IMG.HEIC', type: 'image/heic', size: 3_000_000 }, ...extra });

test('draft is scoped to user and tote; another user never sees it', () => {
  const s = new MemStore();
  writeDraft(s, 'u1', 't1', { mode: 'item', name: 'Caliper', itemKey: 'ik', batchId: 'bk', photos: [photo('a'), photo('b')] });
  const d = readDraft(s, 'u1', 't1');
  assert.equal(d.photos.length, 2);
  assert.equal(d.name, 'Caliper');
  assert.equal(d.itemKey, 'ik');
  assert.equal(readDraft(s, 'u2', 't1'), null);
  assert.equal(readDraft(s, 'u1', 't2'), null);
  // A record copied under another user's key is rejected and removed.
  s.setItem(draftKey('u2', 't1'), s.getItem(draftKey('u1', 't1')));
  assert.equal(readDraft(s, 'u2', 't1'), null);
  assert.equal(s.getItem(draftKey('u2', 't1')), null);
});

test('draft keeps only uploaded references, never photo data', () => {
  const s = new MemStore();
  writeDraft(s, 'u1', 't1', { mode: 'quick', name: '', photos: [photo('a'), { key: 'b', uri: undefined, file: { big: true } }] });
  const raw = s.getItem(draftKey('u1', 't1'));
  assert.ok(!raw.includes('big'));
  assert.equal(readDraft(s, 'u1', 't1').photos.map(p => p.key).join(), 'a');
});

test('nothing unsaved removes the draft; name-only item is kept', () => {
  const s = new MemStore();
  writeDraft(s, 'u1', 't1', { mode: 'item', name: 'Seat rail', photos: [] });
  assert.equal(readDraft(s, 'u1', 't1').name, 'Seat rail');
  writeDraft(s, 'u1', 't1', { mode: 'item', name: ' ', photos: [] });
  assert.equal(s.getItem(draftKey('u1', 't1')), null);
});

test('clear, expiry, bad JSON and full storage', () => {
  const s = new MemStore();
  writeDraft(s, 'u1', 't1', { mode: 'quick', photos: [photo('a')] }, 1000);
  assert.equal(readDraft(s, 'u1', 't1', 1000 + 8 * 24 * 3600e3), null, 'older than 7 days is dropped');
  writeDraft(s, 'u1', 't1', { mode: 'quick', photos: [photo('a')] });
  clearDraft(s, 'u1', 't1');
  assert.equal(readDraft(s, 'u1', 't1'), null);
  s.setItem(draftKey('u1', 't1'), '{not json');
  assert.equal(readDraft(s, 'u1', 't1'), null);
  s.full = true;
  assert.equal(writeDraft(s, 'u1', 't1', { mode: 'quick', photos: [photo('a')] }), false);
  assert.equal(writeDraft(new MemStore(), null, 't1', { photos: [photo('a')] }), false, 'no user, no draft');
});

test('diagnostics: correlated session ids, unclosed session detected after a reload', () => {
  globalThis.localStorage = new MemStore();
  const s1 = diag.startCaptureSession({ container: 'c1' });
  diag.logCapture('camera_launched', { source: 'camera' });
  // Simulate Safari reloading the page: no session_closed is written.
  const s2 = diag.startCaptureSession({ container: 'c1' });
  assert.notEqual(s1, s2);
  const log = diag.readCaptureLog();
  const flag = log.find(e => e.e === 'previous_session_unclosed');
  assert.equal(flag.previous, s1);
  assert.equal(flag.last_event, 'camera_launched');
  diag.endCaptureSession('saved_done');
  diag.startCaptureSession({});
  assert.equal(diag.readCaptureLog().filter(e => e.e === 'previous_session_unclosed').length, 1, 'a closed session is not flagged');
});

test('diagnostics: log is capped at 200 entries', () => {
  globalThis.localStorage = new MemStore();
  for (let i = 0; i < 260; i++) diag.logCapture('resize', { w: i });
  const log = diag.readCaptureLog();
  assert.equal(log.length, 200);
  assert.equal(log.at(-1).w, 259);
});
// E.7.5: Delete Selected in the Contents selection toolbar (shared by Parts Tracker and Storage Mobile).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { contentDeleteAction, selectionActions } from '../src/components/storageMobile/actions/storageActions.js';
import { runSelectionDelete, splitSelection } from '../src/components/storageMobile/contents/deleteSelection.js';

const item = (o = {}) => ({ id: 'e1', size: 2, selected: 2, identified: false, tracked: false, ...o });
// Exactly what ToteContentsView renders in the toolbar.
const toolbar = (sel) => [...selectionActions(sel), contentDeleteAction(sel)].filter(Boolean);

test('screenshot state: 4 unsorted photos selected shows Delete Selected (4) after Move Selected', () => {
  const a = toolbar({ unsorted: 4, groups: [] });
  assert.deepEqual(a.map((x) => x.label), ['Group as Item', 'Separate into Items', 'Move Selected', 'Delete Selected (4)']);
  const del = a[3];
  assert.equal(del.key, 'delete_selected');
  assert.equal(del.destructive, true);
  assert.ok(!del.disabled);
});

test('single unsorted photo and single documented item are deletable', () => {
  assert.equal(toolbar({ unsorted: 1, groups: [] }).at(-1).label, 'Delete Selected (1)');
  assert.equal(toolbar({ unsorted: 0, groups: [item()] }).at(-1).label, 'Delete Selected (1)');
});

test('several documented items and mixed selections count every record', () => {
  assert.equal(contentDeleteAction({ unsorted: 0, groups: [item({ id: 'a' }), item({ id: 'b' })] }).label, 'Delete Selected (2)');
  const mixed = contentDeleteAction({ unsorted: 2, groups: [item(), item({ id: 't', tracked: true })] });
  assert.equal(mixed.label, 'Delete Selected (4)');
  assert.ok(!mixed.disabled, 'mixed selection opens the dialog, which lists protected records');
});

test('only tracked items selected: action is shown disabled with a reason', () => {
  const a = contentDeleteAction({ unsorted: 0, groups: [item({ tracked: true })] });
  assert.equal(a.disabled, true);
  assert.match(a.reason, /Parts Tracker/);
});

test('nothing selected: no delete action', () => {
  assert.equal(contentDeleteAction({ unsorted: 0, groups: [] }), null);
});

test('splitSelection separates protected items by server blockers', () => {
  const { eligible, blocked } = splitSelection([{ id: 'a', blockers: [] }, { id: 'b', blockers: ['linked'] }]);
  assert.deepEqual(eligible.map((e) => e.id), ['a']);
  assert.deepEqual(blocked.map((e) => e.id), ['b']);
});

test('runSelectionDelete: photos first, then each eligible item, with stable keys', async () => {
  const calls = [];
  const api = {
    deletePhotos: async (t, ids, k) => { calls.push(['p', ids.length, k]); return { deleted_photos: ids.length }; },
    deleteContent: async (t, id, m, k) => { calls.push(['c', id, m, k]); return {}; },
  };
  const r = await runSelectionDelete({ api, toteId: 't', photoIds: ['1', '2', '3', '4'], entries: [{ id: 'a' }, { id: 'b' }], photoMode: 'delete', opKey: 'opX' });
  assert.deepEqual(r, { photos: 4, entries: 2, failed: null });
  assert.deepEqual(calls, [['p', 4, 'opXp'], ['c', 'a', 'delete', 'opXc0'], ['c', 'b', 'delete', 'opXc1']]);
});

test('runSelectionDelete stops at the first failure and reports it', async () => {
  const api = {
    deletePhotos: async (t, ids) => ({ deleted_photos: ids.length }),
    deleteContent: async (t, id) => { if (id === 'b') throw new Error('changed'); return {}; },
  };
  const r = await runSelectionDelete({ api, toteId: 't', photoIds: [], entries: [{ id: 'a' }, { id: 'b', name: 'B' }, { id: 'c' }], photoMode: 'keep_unsorted', opKey: 'opY' });
  assert.equal(r.entries, 1);
  assert.deepEqual(r.failed, { name: 'B', error: 'changed' });
});
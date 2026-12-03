// Sticker metadata follows the label: unused labels and activated totes restore their own saved
// name/category into print drafts, edits become saves on the right record, and a mixed batch renders
// each sticker with its own category in the canonical PDF.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildSync } from 'esbuild';
import { writeFileSync } from 'node:fs';

const entry = '/tmp/sticker-meta-entry.mjs', out = '/tmp/sticker-meta-bundle.mjs';
writeFileSync(entry, `export * from '/app/src/components/inventory/labels/labelDrafts.js';
export { buildStickerPdf } from '/app/src/lib/stickerPdf.js';`);
buildSync({ entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'silent',
  jsx: 'automatic', alias: { '@': '/app/src', jspdf: '/app/node_modules/jspdf/dist/jspdf.es.min.js' } });
const M = await import(out);

const cats = [
  { id: 'c_bl', name: 'BRYAN & LAURA', color: '#860d96', active: true },
  { id: 'c_mech', name: 'Mechanical', color: '#16a34a', active: true },
  { id: 'c_gen', key: 'general', name: 'General Storage', color: '#6b7280', active: true },
];
// Shape returned by storageLabels get_batch: one activated (tote values), two unused (label values).
const batch = [
  { id: 'L1', short_code: '26_TOTE_000031', qr_code_value: 'AK_CTR:L1', container_type: 'tote', label_state: 'activated', container_id: 'C1', name: 'CLAY POTS', storage_category_id: 'c_mech' },
  { id: 'L2', short_code: '26_TOTE_000032', qr_code_value: 'AK_CTR:L2', container_type: 'tote', label_state: 'reserved', container_id: null, name: 'SCREEN PORCH', storage_category_id: 'c_bl' },
  { id: 'L3', short_code: '26_TOTE_000033', qr_code_value: 'AK_CTR:L3', container_type: 'tote', label_state: 'reserved', container_id: null, name: '', storage_category_id: null },
];

test('saved name/category restore with no pending changes', () => {
  const drafts = batch.map(M.draftFromReserved);
  assert.deepEqual(drafts.map(d => [d.name, d.category_id]), [['CLAY POTS', 'c_mech'], ['SCREEN PORCH', 'c_bl'], ['', null]]);
  assert.equal(drafts[0].container_id, 'C1'); assert.equal(drafts[0].label_id, null);
  assert.equal(drafts[1].label_id, 'L2');
  assert.deepEqual(M.pendingChanges(drafts), []);
});

test('edits save to the tote when activated and to the label when unused', () => {
  const drafts = batch.map(M.draftFromReserved).map((d, i) => i === 0 ? { ...d, name: 'CLAY POTS LARGE' } : i === 2 ? { ...d, name: 'YARD ART', category_id: 'c_bl' } : d);
  const pending = M.pendingChanges(drafts);
  assert.deepEqual(pending, [{ container_id: 'C1', name: 'CLAY POTS LARGE' }, { label_id: 'L3', name: 'YARD ART', storage_category_id: 'c_bl' }]);
  const saved = M.markSaved(drafts, [{ id: 'C1', name: 'CLAY POTS LARGE', storage_category_id: 'c_mech' }, { id: 'L3', name: 'YARD ART', storage_category_id: 'c_bl' }]);
  assert.deepEqual(M.pendingChanges(saved), []);
});

test('activated tote without a category prints General, never a guessed one', () => {
  const d = M.draftFromContainer({ id: 'C9', short_code: '26_TOTE_000020', qr_code_value: 'AK_CTR:C9', name: 'Lawn Art' });
  assert.equal(M.toPrintLabel(d, cats).category.name, 'General Storage');
});

test('mixed-category batch renders each sticker with its own category', async () => {
  const labels = batch.map(M.draftFromReserved).map(d => M.toPrintLabel(d, cats));
  assert.deepEqual(labels.map(l => l.category.name), ['Mechanical', 'BRYAN & LAURA', 'General Storage']);
  const file = await M.buildStickerPdf(labels, 'AK-mixed.pdf');
  const s = Buffer.from(await file.arrayBuffer()).toString('latin1');
  assert.ok(s.startsWith('%PDF-'));
  for (const t of ['26_TOTE_000031', '26_TOTE_000032', '26_TOTE_000033', 'MECHANICAL', 'BRYAN & LAURA', 'SCREEN PORCH']) assert.ok(s.includes(t), t);
});
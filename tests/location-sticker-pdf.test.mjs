// Location sticker PDF: distinct black-and-white format, six per US Letter page, QR = /sl/{id} link.
// Built from existing location identities only; nothing is created.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildSync } from 'esbuild';
import { writeFileSync } from 'node:fs';

const entry = '/tmp/loc-pdf-entry.mjs', out = '/tmp/loc-pdf-bundle.mjs';
writeFileSync(entry, `export * from '/app/src/lib/locationStickerPdf.js';
export { buildLocationIndex } from '/app/src/lib/locationIndex.js';
export { locationQrPayload, locationIdFromUrl } from '/app/src/lib/toteQrUrl.js';
export { parseQRPayload } from '/app/src/lib/resolveStorageScan.js';`);
buildSync({ entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'silent',
  jsx: 'automatic', alias: { '@': '/app/src', jspdf: '/app/node_modules/jspdf/dist/jspdf.es.min.js' } });
const M = await import(out);

const locs = [
  { id: '6b10daacdc6e883cfec536cc', location_area: 'AK Shop' },
  { id: '6b10daadcb832bfd9251aaa5', location_area: 'Upholstery Area', parent_id: '6b10daacdc6e883cfec536cc' },
  { id: '6b10daaff3207071c779b624', location_area: 'Bench Drawers', parent_id: '6b10daadcb832bfd9251aaa5' },
  { id: '6b10daaecc9c837a3060e8d7', location_area: 'Trailer' },
  { id: '6b10dab057fc55d8ff0c5482', location_area: 'Bench Drawers', parent_id: '6b10daaecc9c837a3060e8d7' },
  { id: '6a984fd9fe658d9c04620146', location_area: 'Receiving', short_code: 'RCV' },
  { id: '6a26b7f9c359135b4f210612', location_area: 'AK Office' },
];

test('paths distinguish identical names; loops do not hang', () => {
  const idx = M.buildLocationIndex(locs);
  assert.equal(idx.pathText('6b10daaff3207071c779b624'), 'AK Shop / Upholstery Area / Bench Drawers');
  assert.equal(idx.pathText('6b10dab057fc55d8ff0c5482'), 'Trailer / Bench Drawers');
  const loop = M.buildLocationIndex([{ id: 'a', location_area: 'A', parent_id: 'b' }, { id: 'b', location_area: 'B', parent_id: 'a' }]);
  assert.equal(loop.roots.length >= 1, true);
});

test('location QR link round-trips and parses as a location, not a tote', () => {
  const url = M.locationQrPayload('6b10daaff3207071c779b624');
  assert.equal(url, 'https://projects.achtungkraft.com/sl/6b10daaff3207071c779b624');
  assert.deepEqual(M.parseQRPayload(url), { type: 'LOCATION', id: '6b10daaff3207071c779b624' });
  assert.equal(M.parseQRPayload('AK_LOCATION:6b10daaff3207071c779b624').type, 'LOCATION');
});

test('seven stickers = two US Letter pages with location design text', async () => {
  const labels = M.toLocationLabels(locs, locs);
  assert.equal(labels[2].path, 'AK Shop / Upholstery Area');
  assert.equal(labels[5].short_code, 'RCV');
  assert.equal(labels[0].short_code, 'LOC-C536CC');
  const file = await M.buildLocationStickerPdf(labels, 'AK-location-stickers.pdf');
  const bytes = Buffer.from(await file.arrayBuffer());
  writeFileSync('/tmp/ak-location-stickers.pdf', bytes);
  const s = bytes.toString('latin1');
  assert.ok(s.startsWith('%PDF-'));
  assert.equal((s.match(/\/Type \/Page\b/g) || []).length, 2);
  assert.ok(s.includes('STORAGE LOCATION'));
  assert.ok(s.includes('SCAN TO VIEW OR PUT AWAY'));
  assert.ok(s.includes('DRAWERS') && s.includes('IN: AK SHOP /') && s.includes('UPHOLSTERY AREA'));
  assert.ok(!s.includes('CLIENT:'), 'no tote write-in fields');
});
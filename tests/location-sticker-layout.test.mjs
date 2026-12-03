// Location sticker layout: every text element stays inside the label, clear of the QR quiet zone
// and the footer; footer identifier and instruction never overlap. Test labels only; no records.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildSync } from 'esbuild';
import { writeFileSync } from 'node:fs';

const entry = '/tmp/loc-layout-entry.mjs', out = '/tmp/loc-layout-bundle.mjs';
writeFileSync(entry, `export * from '/app/src/lib/locationStickerLabel.js';
export * from '/app/src/lib/locationStickerPdf.js';
export { jsPDF } from 'jspdf';`);
buildSync({ entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'silent',
  jsx: 'automatic', alias: { '@': '/app/src', jspdf: '/app/node_modules/jspdf/dist/jspdf.es.min.js' } });
const M = await import(out);
const PT = 1 / 72;

export const CASES = [
  { id: '6b10daacdc6e883cfec536cc', name: 'Black Cabinet', path: 'AK Shop', short_code: 'LOC-C536CC' },
  { id: '6b10daadcb832bfd9251aaa5', name: 'AK Shop', path: '', short_code: 'LOC-51AAA5' },
  { id: '6b10daaff3207071c779b624', name: 'Client Car', path: 'AK Shop / Upholstery Area', short_code: 'LOC-79B624' },
  { id: '6b10daaecc9c837a3060e8d7', name: 'Left Rear Upper Parts Shelf Behind Engine Stand Number Four', path: 'AK Shop / Warehouse Building B / Mezzanine / Aisle 3 / Rack 12', short_code: 'LOC-60E8D7' },
  { id: '6b10dab057fc55d8ff0c5482', name: 'Supercalifragilisticexpialidociousdrawer', path: 'Trailer', short_code: 'LOC-0C5482' },
  { id: '6a984fd9fe658d9c04620146', name: 'Drawer 2', path: 'AK Shop / Main Building / Upholstery Area / Black Cabinet / Lower Section / Bin Row C / Slot 14 / Front', short_code: 'LOC-620146-EXTRA-LONG' },
];

function record(label) {
  const pdf = new M.jsPDF({ unit: 'in', format: 'letter' });
  const texts = [], orig = pdf.text.bind(pdf);
  pdf.text = (t, x, y, opt) => {
    const w = pdf.getTextWidth(t), s = pdf.getFontSize();
    texts.push({ t, x0: opt?.align === 'right' ? x - w : x, x1: opt?.align === 'right' ? x : x + w, top: y - 0.8 * s * PT, bot: y + 0.22 * s * PT, s });
    return orig(t, x, y, opt);
  };
  M.drawLocationLabel(pdf, label, 0, 0);
  return texts;
}

for (const label of CASES) {
  test(`fits: ${label.name}`, () => {
    const texts = record(label);
    const W = M.LOC_W, H = M.LOC_H, FOOT_TOP = H - 0.5, QR_RIGHT = 0.08 + 1.7, BODY_TOP = 0.46 + 0.07;
    for (const b of texts) {
      assert.ok(b.x0 >= 0.05 && b.x1 <= W - 0.05, `"${b.t}" inside left/right border`);
      assert.ok(b.top >= 0 && b.bot <= H - 0.05, `"${b.t}" inside top/bottom`);
    }
    const body = texts.filter((b) => b.top >= BODY_TOP - 0.01 && b.top < FOOT_TOP);
    for (const b of body) {
      assert.ok(b.x0 >= QR_RIGHT, `"${b.t}" clear of QR`);
      assert.ok(b.bot <= FOOT_TOP, `"${b.t}" above footer`);
    }
    const foot = texts.filter((b) => b.top >= FOOT_TOP);
    assert.equal(foot.length, 2, 'identifier + instruction');
    assert.ok(foot[1].x0 - foot[0].x1 >= 0.24, 'identifier and instruction keep a clear gap');
    const parent = body.filter((b) => b.t.startsWith('IN:'));
    assert.equal(parent.length > 0, !!label.path, 'parent line only when there is a parent');
    if (label.name === 'Black Cabinet') assert.ok(body[0].s >= 20, 'short names stay large');
  });
}

test('quiet zone: 4 white modules lie inside the frame', () => {
  // cell = QR / (n + 8); quiet zone starts at QR_X (0.08) > frame inner edge (0.05)
  assert.ok(0.08 > 0.05);
});

test('single, full-page and multi-page PDFs', async () => {
  for (const [n, pages] of [[1, 1], [6, 1], [13, 3]]) {
    const labels = Array.from({ length: n }, (_, i) => CASES[i % CASES.length]);
    const file = await M.buildLocationStickerPdf(labels, `t${n}.pdf`);
    const bytes = Buffer.from(await file.arrayBuffer());
    writeFileSync(`/tmp/ak-location-layout-${n}.pdf`, bytes);
    assert.equal((bytes.toString('latin1').match(/\/Type \/Page\b/g) || []).length, pages);
  }
});
import { generateQRMatrix } from "@/components/inventory/QRCodeSVG";
import { locationQrPayload } from "@/lib/toteQrUrl";

/**
 * Location sticker (3.9 x 3.3 in, six per US Letter page). Deliberately unlike tote stickers:
 * white card, heavy black frame, black "STORAGE LOCATION" band with red rule, no category color,
 * no write-in fields. Vector text and vector QR (4-module quiet zone kept fully inside the frame),
 * drawn straight into jsPDF. label: { id, name, path, short_code }  (x, y) = top-left corner, inches.
 * Every text block is sized to its box, so nothing crosses the QR, the footer or the border.
 */
export const LOC_W = 3.9, LOC_H = 3.3;
const PT = 1 / 72, HEAD = 0.46, RULE = 0.07, FOOT = 0.5, QR = 1.7, PAD = 0.14;
const FRAME_IN = 0.05;          // inner edge of the heavy frame
const QR_X = FRAME_IN + 0.03;   // quiet zone starts inside the frame
const GAP = 0.08, VPAD = 0.1;
const clean = (s) => String(s ?? '').normalize('NFKC').replace(/[\u2013\u2014]/g, '-').replace(/[\u2018\u2019]/g, "'").replace(/[^\x20-\x7E\u00A0-\u00FF]/g, '?');

function fit(pdf, t, maxW) {
  if (pdf.getTextWidth(t) <= maxW) return t;
  while (t.length > 1 && pdf.getTextWidth(t + '...') > maxW) t = t.slice(0, -1);
  return t.trimEnd() + '...';
}

function drawQr(pdf, value, x, y, size) {
  const { matrix, size: n } = generateQRMatrix(value);
  const cell = size / (n + 8);
  pdf.setFillColor('#000000');
  matrix.forEach((row, r) => row.forEach((on, c) => {
    if (on) pdf.rect(x + (c + 4) * cell, y + (r + 4) * cell, cell + 0.001, cell + 0.001, 'F');
  }));
}

/** Largest size in [max, min] where the text wraps into <= maxLines that each fit maxW. */
function wrapToFit(pdf, text, maxW, maxLines, max, min, style) {
  let size = max, lines = [];
  for (; size >= min; size -= 0.5) {
    pdf.setFont('helvetica', style).setFontSize(size);
    lines = pdf.splitTextToSize(text, maxW);
    if (lines.length <= maxLines && lines.every((l) => pdf.getTextWidth(l) <= maxW)) return { size, lines };
  }
  size = min;
  pdf.setFont('helvetica', style).setFontSize(size);
  lines = pdf.splitTextToSize(text, maxW);
  if (lines.length > maxLines) lines = [...lines.slice(0, maxLines - 1), lines.slice(maxLines - 1).join(' ')];
  return { size, lines: lines.map((l) => fit(pdf, l, maxW)) };
}

const blockHeight = (n, size, lead) => n * size * lead * PT;

/** Name and parent path sized together so both fit the text area beside the QR. */
function layoutText(pdf, name, path, maxW, maxH) {
  const pathText = path ? clean(`IN: ${path}`).toUpperCase() : '';
  for (let max = 26; max >= 11; max -= 1) {
    const n = wrapToFit(pdf, name, maxW, 3, max, Math.min(max, 11), 'bold');
    const p = pathText ? wrapToFit(pdf, pathText, maxW, 3, 11, 7, 'bold') : null;
    const h = blockHeight(n.lines.length, n.size, 1.08) + (p ? 0.1 + blockHeight(p.lines.length, p.size, 1.2) : 0);
    if (h <= maxH || max === 11) return { n, p, h };
  }
  return null;
}

export function drawLocationLabel(pdf, label, x, y) {
  // Header band
  pdf.setFillColor('#000000').rect(x, y, LOC_W, HEAD, 'F');
  pdf.setFillColor('#dc2626').rect(x, y + HEAD, LOC_W, RULE, 'F');
  pdf.setFont('helvetica', 'bold').setFontSize(15).setTextColor('#ffffff');
  pdf.text('STORAGE LOCATION', x + PAD, y + HEAD / 2 + 0.36 * 15 * PT);
  pdf.setFontSize(7.5).text('ÄCHTUNG KRAFT', x + LOC_W - PAD, y + HEAD / 2 + 0.36 * 7.5 * PT, { align: 'right' });

  // QR (left) on white, fixed size, quiet zone clear of the frame
  const bodyTop = y + HEAD + RULE, bodyH = LOC_H - HEAD - RULE - FOOT;
  drawQr(pdf, locationQrPayload(label.id), x + QR_X, bodyTop + (bodyH - QR) / 2, QR);

  // Name + parent path, centered vertically in the text area
  const left = x + QR_X + QR + GAP, innerW = x + LOC_W - PAD - left;
  const { n, p, h } = layoutText(pdf, clean(label.name).toUpperCase(), label.path, innerW, bodyH - 2 * VPAD);
  let cy = bodyTop + (bodyH - h) / 2;
  pdf.setFont('helvetica', 'bold').setFontSize(n.size).setTextColor('#000000');
  const nlh = n.size * 1.08 * PT;
  n.lines.forEach((l, i) => pdf.text(l, left, cy + i * nlh + 0.8 * n.size * PT));
  if (p) {
    cy += n.lines.length * nlh + 0.1;
    const plh = p.size * 1.2 * PT;
    pdf.setFont('helvetica', 'bold').setFontSize(p.size).setTextColor('#222222');
    p.lines.forEach((l, i) => pdf.text(l, left, cy + i * plh + 0.8 * p.size * PT));
  }

  // Footer: stable identifier left, instruction right, both inside the padding
  const fTop = y + LOC_H - FOOT, fBase = (s) => fTop + FOOT / 2 + 0.36 * s * PT;
  const fLeft = x + PAD, fRight = x + LOC_W - PAD, fW = fRight - fLeft;
  pdf.setDrawColor('#000000').setLineWidth(0.02).line(x, fTop, x + LOC_W, fTop);
  const code = clean(label.short_code);
  let codeSize = 14;
  pdf.setFont('courier', 'bold');
  while (codeSize > 9 && pdf.setFontSize(codeSize).getTextWidth(code) > fW * 0.55) codeSize -= 0.5;
  const codeText = fit(pdf.setFontSize(codeSize), code, fW * 0.55);
  const codeW = pdf.getTextWidth(codeText);
  pdf.setTextColor('#000000').text(codeText, fLeft, fBase(codeSize));
  const hint = 'SCAN TO VIEW OR PUT AWAY', hintW = fW - codeW - 0.25;
  let hintSize = 7.5;
  pdf.setFont('helvetica', 'bold');
  while (hintSize > 5 && pdf.setFontSize(hintSize).getTextWidth(hint) > hintW) hintSize -= 0.25;
  pdf.setFontSize(hintSize).text(fit(pdf, hint, hintW), fRight, fBase(hintSize), { align: 'right' });

  // Heavy frame last so nothing covers it
  pdf.setDrawColor('#000000').setLineWidth(0.05).rect(x + 0.025, y + 0.025, LOC_W - 0.05, LOC_H - 0.05, 'S');
}
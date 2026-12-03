import { generateQRMatrix } from "@/components/inventory/QRCodeSVG";
import { locationQrPayload } from "@/lib/toteQrUrl";

/**
 * Location sticker (4 x 3.3 in, six per US Letter page). Deliberately unlike tote stickers:
 * white card, heavy black frame, black "STORAGE LOCATION" band with red rule, no category color,
 * no write-in fields. Vector text and vector QR (4-module quiet zone), drawn straight into jsPDF.
 * label: { id, name, path, short_code }  (x, y) = top-left corner, inches.
 */
export const LOC_W = 3.9, LOC_H = 3.3;
const PT = 1 / 72, HEAD = 0.46, FOOT = 0.5, QR = 1.7, PAD = 0.14;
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

export function drawLocationLabel(pdf, label, x, y) {
  // Header band
  pdf.setFillColor('#000000').rect(x, y, LOC_W, HEAD, 'F');
  pdf.setFillColor('#dc2626').rect(x, y + HEAD, LOC_W, 0.07, 'F');
  pdf.setFont('helvetica', 'bold').setFontSize(15).setTextColor('#ffffff');
  pdf.text('STORAGE LOCATION', x + PAD, y + HEAD / 2 + 0.36 * 15 * PT, { charSpace: 0.012 });
  pdf.setFontSize(7.5).text('ÄCHTUNG KRAFT', x + LOC_W - PAD, y + HEAD / 2 + 0.36 * 7.5 * PT, { align: 'right' });

  // QR (left) on white
  const bodyTop = y + HEAD + 0.07, bodyH = LOC_H - HEAD - 0.07 - FOOT;
  drawQr(pdf, locationQrPayload(label.id), x + 0.04, bodyTop + (bodyH - QR) / 2, QR);

  // Name (largest that fits in 3 lines) + parent path
  const left = x + QR + 0.1, innerW = LOC_W - QR - 0.1 - PAD;
  const name = clean(label.name).toUpperCase();
  let size = 26, lines = [];
  for (; size >= 11; size -= 1) {
    pdf.setFont('helvetica', 'bold').setFontSize(size);
    lines = pdf.splitTextToSize(name, innerW);
    if (lines.length <= 3 && lines.every((l) => pdf.getTextWidth(l) <= innerW)) break;
  }
  if (lines.length > 3) lines = [...lines.slice(0, 2), fit(pdf, lines.slice(2).join(' '), innerW)];
  const lh = size * 1.05 * PT;
  pdf.setFontSize(8);
  const pathLines = label.path ? pdf.splitTextToSize(clean(`IN: ${label.path}`), innerW).slice(0, 2) : [];
  const blockH = lines.length * lh + (pathLines.length ? 0.1 + pathLines.length * 8 * 1.2 * PT : 0);
  let cy = bodyTop + (bodyH - blockH) / 2;
  pdf.setFont('helvetica', 'bold').setFontSize(size).setTextColor('#000000');
  lines.forEach((l, i) => pdf.text(l, left, cy + i * lh + 0.78 * size * PT));
  cy += lines.length * lh + 0.1;
  pdf.setFont('helvetica', 'normal').setFontSize(8).setTextColor('#333333');
  pathLines.forEach((l, i) => pdf.text(l, left, cy + (i + 0.8) * 8 * 1.2 * PT));

  // Footer: stable identifier + instruction
  const fTop = y + LOC_H - FOOT;
  pdf.setDrawColor('#000000').setLineWidth(0.02).line(x, fTop, x + LOC_W, fTop);
  pdf.setFont('courier', 'bold').setFontSize(14).setTextColor('#000000');
  pdf.text(clean(label.short_code), x + PAD, fTop + FOOT / 2 + 0.36 * 14 * PT);
  pdf.setFont('helvetica', 'bold').setFontSize(7.5);
  pdf.text('SCAN TO VIEW OR PUT AWAY', x + LOC_W - PAD, fTop + FOOT / 2 + 0.36 * 7.5 * PT, { align: 'right', charSpace: 0.008 });

  // Heavy frame last so nothing covers it
  pdf.setDrawColor('#000000').setLineWidth(0.05).rect(x + 0.025, y + 0.025, LOC_W - 0.05, LOC_H - 0.05, 'S');
}
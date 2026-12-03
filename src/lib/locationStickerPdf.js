import { jsPDF } from "jspdf";
import { drawLocationLabel, LOC_W, LOC_H } from "@/lib/locationStickerLabel";
import { printStickerPdf } from "@/lib/stickerPdf";
import { buildLocationIndex, locationLabelId } from "@/lib/locationIndex";

export const LOCATIONS_PER_PAGE = 6;

/**
 * Location sticker sheet: US Letter, .25 in margins, 2 columns x 3 rows of 3.9 x 3.3 in stickers
 * (.2 in column gap, .3 in row gap). Same vector approach and print/share path as tote stickers.
 */
export async function buildLocationStickerPdf(labels, fileName) {
  const pdf = new jsPDF({ unit: 'in', format: 'letter', orientation: 'portrait' });
  pdf.setProperties({ title: fileName, creator: 'AK Projects location stickers' });
  labels.forEach((label, i) => {
    const slot = i % LOCATIONS_PER_PAGE;
    if (i && !slot) pdf.addPage('letter', 'portrait');
    const col = slot % 2, row = Math.floor(slot / 2);
    drawLocationLabel(pdf, label, 0.25 + col * (LOC_W + 0.2), 0.25 + row * (LOC_H + 0.3));
  });
  return new File([pdf.output('blob')], fileName, { type: 'application/pdf' });
}

/** Print-job labels from existing Location records. Reads only; never creates or changes a record. */
export function toLocationLabels(selected, allLocations) {
  const index = buildLocationIndex(allLocations);
  return selected.map((l) => ({
    id: l.id, name: l.location_area || 'Unnamed', path: index.parentText(l.id),
    short_code: locationLabelId(l), qr_code_value: `AK_LOCATION:${l.id}`,
  }));
}

/** Desktop shortcut: build and print location stickers directly. */
export async function printLocationStickers(selected, allLocations) {
  const labels = toLocationLabels(selected, allLocations);
  const file = await buildLocationStickerPdf(labels, `AK-location-${labels[0].short_code}.pdf`);
  return printStickerPdf(file);
}
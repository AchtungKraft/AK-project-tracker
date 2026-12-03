import { useMemo, useState } from "react";
import PickerPanel from "./PickerPanel";
import PickerRow, { PickerSection, PickerMessage } from "./PickerRow";
import LocationTreeRows from "./LocationTreeRows";
import LocationScanButton from "./LocationScanButton";
import { buildLocationIndex } from "@/lib/locationIndex";
import { resolveStorageScan } from "@/lib/resolveStorageScan";
import { getRecentPicks, rememberPick } from "@/lib/recentPicks";
import LocationForm from "../locations/LocationForm";
import AddLocationButton from "./AddLocationButton";

/**
 * Searchable, scannable location picker over the existing Location hierarchy.
 * `isSelectable(l)` keeps each workflow's own eligibility rule; `excludeIds` (Set) hides e.g. the current spot.
 * onPick(location, fullPathText)
 */
export default function LocationBrowser({ locations = [], isSelectable, excludeIds, excludedMessage, selectedId, onPick, onBack, title = 'Select location', allowCreate = false }) {
  const index = useMemo(() => buildLocationIndex(locations), [locations]);
  const [q, setQ] = useState('');
  const [scanError, setScanError] = useState('');
  const [creating, setCreating] = useState(false);
  const can = (l) => !!l && l.active !== false && !excludeIds?.has(l.id) && (!isSelectable || isSelectable(l));

  const pick = (l) => { rememberPick('location', l.id); onPick(l, index.pathText(l.id)); };
  const sub = (l) => [index.parentText(l.id) || 'Top level', l.short_code].filter(Boolean).join(' · ');
  const row = (l) => <PickerRow key={l.id} title={l.location_area || 'Unnamed'} subtitle={sub(l)} selected={l.id === selectedId} onClick={() => pick(l)} />;

  const onScan = (raw) => {
    const r = resolveStorageScan(raw, { locations });
    if (r.entity_type !== 'LOCATION') return setScanError('That is not a location code. Scan the shelf or bin sticker.');
    if (!r.valid) return setScanError(r.error || 'Location unavailable');
    const l = index.byId.get(r.entity_id);
    if (!can(l)) return setScanError(excludeIds?.has(r.entity_id) ? (excludedMessage || 'That location cannot be used here.') : 'That location cannot be used here.');
    setScanError('');
    pick(l);
  };

  // Create without leaving the workflow; the new location is selected but nothing is moved yet.
  const onCreated = (l) => {
    rememberPick('location', l.id);
    const path = [l.parent_id ? index.pathText(l.parent_id) : null, l.location_area].filter(Boolean).join(' / ');
    if (!isSelectable || isSelectable(l)) onPick(l, path);
  };
  if (creating) {
    return <LocationForm embedded mode="create" locations={locations} onClose={() => setCreating(false)} onSaved={onCreated} />;
  }

  const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
  let body;
  if (terms.length) {
    const hits = locations.filter(can)
      .filter((l) => terms.every((t) => `${index.pathText(l.id)} ${l.short_code || ''}`.toLowerCase().includes(t)))
      .sort((a, b) => index.pathText(a.id).localeCompare(index.pathText(b.id))).slice(0, 100);
    body = hits.length ? hits.map(row) : <PickerMessage>No locations match “{q}”.</PickerMessage>;
  } else {
    const recent = getRecentPicks('location').map((id) => index.byId.get(id)).filter(can).slice(0, 5);
    body = (
      <>
        {recent.length > 0 && <><PickerSection>Recently used</PickerSection>{recent.map(row)}</>}
        <PickerSection>All locations</PickerSection>
        <LocationTreeRows index={index} can={can} selectedId={selectedId} onPick={pick} />
      </>
    );
  }

  return (
    <PickerPanel title={title} query={q} onQuery={setQ} onBack={onBack} placeholder="Search name or path, e.g. upholstery drawers"
      actions={<>
        <LocationScanButton onScan={onScan} error={scanError} onStart={() => setScanError('')} />
        {allowCreate && <AddLocationButton onClick={() => setCreating(true)} />}
      </>}>
      {body}
    </PickerPanel>
  );
}
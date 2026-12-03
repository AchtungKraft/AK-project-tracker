import PickerRow, { PickerMessage } from "../pickers/PickerRow";
import LocationTreeRows from "../pickers/LocationTreeRows";

const badgeOf = (l) => (l.tote_count ? `${l.tote_count} tote${l.tote_count === 1 ? '' : 's'}` : null);
const always = () => true;

/** Locations home list: full-path search results, or the expandable hierarchy, with tote counts. */
export default function LocationSearchList({ locations, index, query, isChecked, onPick }) {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!terms.length) return <LocationTreeRows index={index} can={always} isSelected={isChecked} badgeOf={badgeOf} onPick={onPick} />;
  const hits = locations
    .filter((l) => terms.every((t) => `${index.pathText(l.id)} ${l.short_code || ''}`.toLowerCase().includes(t)))
    .sort((a, b) => index.pathText(a.id).localeCompare(index.pathText(b.id)));
  if (!hits.length) return <PickerMessage>No locations match “{query}”.</PickerMessage>;
  return hits.map((l) => (
    <PickerRow key={l.id} title={l.location_area || 'Unnamed'} subtitle={index.parentText(l.id) || 'Top level'}
      badge={badgeOf(l)} selected={isChecked(l)} onClick={() => onPick(l)} />
  ));
}
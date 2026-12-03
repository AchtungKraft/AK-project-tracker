const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

/** What the server found in the tote before deleting it. */
export default function DeleteToteSummary({ p }) {
  const rows = [
    plural(p.entries, 'documented item') + (p.identified_entries ? ` (${p.identified_entries} identified)` : ''),
    `${plural(p.photos, 'photo')} (${p.unsorted_photos} unsorted)`,
    p.inventory.length ? `${plural(p.inventory.length, 'inventory record')} with stock` : 'No inventory with stock',
    p.active_reservations ? plural(p.active_reservations, 'active reservation') : 'No active reservations',
    p.pending_transfers ? plural(p.pending_transfers, 'pending move') : 'No pending moves',
  ];
  return (
    <div className="space-y-1.5">
      <ul className="space-y-0.5 rounded border border-gray-800 bg-gray-900/50 p-2 text-xs text-gray-300">
        {rows.map((r) => <li key={r}>{r}</li>)}
      </ul>
      {p.inventory.length > 0 && (
        <ul className="space-y-0.5 rounded border border-red-900/50 bg-red-950/20 p-2 text-xs text-red-200">
          {p.inventory.map((i, n) => (
            <li key={n} className="flex justify-between gap-2"><span className="truncate">{i.part_name}</span>
              <span className="shrink-0">{i.on_hand} on hand{i.reserved ? `, ${i.reserved} reserved` : ''}</span></li>
          ))}
        </ul>
      )}
    </div>
  );
}
const n = (v, one, many) => `${v} ${v === 1 ? one : many}`;

/** Server-calculated impact of a removal. Rows with nothing to move are omitted. */
export default function RemovalImpactSummary({ preview }) {
  const c = preview.counts;
  const rows = [
    ['Locations removed', preview.locations_removed],
    ['Totes / containers', c.totes, c.tote_stock_records ? `${n(c.tote_stock_records, 'stock record', 'stock records')} stay inside` : null],
    ['Loose stock records', c.loose_inventory_records, c.loose_inventory_records ? `${c.loose_inventory_units} units${c.loose_reserved_units ? `, ${c.loose_reserved_units} reserved` : ''}` : null],
    ['Loose stored items', c.loose_stored_property],
    ['Tracked material pieces', c.material_instances],
    ['Totes that call it home', c.totes_with_this_home, c.totes_with_this_home ? 'home cleared, totes stay put' : null],
  ].filter(([, v], i) => i === 0 || v > 0);

  return (
    <div className="rounded-xl border border-gray-800 bg-gray-950 divide-y divide-gray-800 text-sm">
      {rows.map(([label, value, note]) => (
        <div key={label} className="flex items-baseline gap-3 px-3 py-2">
          <span className="flex-1 text-gray-300">{label}{note && <span className="block text-xs text-gray-500">{note}</span>}</span>
          <span className="font-semibold text-white tabular-nums">{value}</span>
        </div>
      ))}
      <div className="flex items-baseline gap-3 px-3 py-2 bg-amber-950/20">
        <span className="flex-1 font-medium text-amber-200">Moving to Unassigned</span>
        <span className="font-bold text-amber-200 tabular-nums">{c.total_moving}</span>
      </div>
    </div>
  );
}
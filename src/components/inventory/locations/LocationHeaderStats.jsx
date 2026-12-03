const Stat = ({ value, label }) => (
  <span><span className="text-white font-semibold">{value}</span> {label}</span>
);

/** Direct counts (only this location) separated from totals that include every sublocation. */
export default function LocationHeaderStats({ direct, total, sublocationCount }) {
  const hasSub = sublocationCount > 0;
  return (
    <div className="rounded-lg border border-gray-800 bg-gray-900/40 px-3 py-2 text-xs text-gray-400 space-y-1">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <span className="text-[10px] uppercase tracking-wide text-gray-500 w-24 shrink-0">Directly here</span>
        <Stat value={direct.containers} label={direct.containers === 1 ? 'container' : 'containers'} />
        <Stat value={direct.parts} label={direct.parts === 1 ? 'stock part' : 'stock parts'} />
        <Stat value={direct.units} label={direct.units === 1 ? 'unit' : 'units'} />
        <Stat value={sublocationCount} label={sublocationCount === 1 ? 'sublocation' : 'sublocations'} />
      </div>
      {hasSub && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="text-[10px] uppercase tracking-wide text-gray-500 w-24 shrink-0">Incl. sublocations</span>
          <Stat value={total.containers} label={total.containers === 1 ? 'container' : 'containers'} />
          <Stat value={total.parts} label={total.parts === 1 ? 'stock part' : 'stock parts'} />
          <Stat value={total.units} label={total.units === 1 ? 'unit' : 'units'} />
          <Stat value={total.locations} label={total.locations === 1 ? 'nested location' : 'nested locations'} />
        </div>
      )}
    </div>
  );
}
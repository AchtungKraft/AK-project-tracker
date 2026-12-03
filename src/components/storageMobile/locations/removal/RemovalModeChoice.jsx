import { cn } from "@/lib/utils";

/** Option A (default) keeps sublocations; Option B removes the whole hierarchy. */
export default function RemovalModeChoice({ mode, onChange, descendants, keptMoveTo, disabled }) {
  const options = [
    { key: 'this_only', title: 'Remove this location only', text: `Its ${descendants === 1 ? 'sublocation moves' : `${descendants} sublocations move`} up to ${keptMoveTo}, with everything stored in them.` },
    { key: 'with_descendants', title: `Remove location and all ${descendants} sublocation${descendants === 1 ? '' : 's'}`, text: 'Everything stored anywhere in this branch moves to Unassigned.' },
  ];
  return (
    <div className="space-y-2" role="radiogroup" aria-label="Sublocation handling">
      {options.map((o) => (
        <button key={o.key} type="button" role="radio" aria-checked={mode === o.key} disabled={disabled} onClick={() => onChange(o.key)}
          className={cn("w-full text-left rounded-xl border p-3 transition-colors",
            mode === o.key ? "border-red-500 bg-red-950/30" : "border-gray-700 bg-gray-950 hover:border-gray-500")}>
          <span className="flex items-center gap-2 text-sm font-semibold text-white">
            <span className={cn("w-4 h-4 rounded-full border-2 shrink-0", mode === o.key ? "border-red-500 bg-red-500" : "border-gray-500")} />
            {o.title}
          </span>
          <span className="block text-xs text-gray-400 mt-1 pl-6">{o.text}</span>
        </button>
      ))}
    </div>
  );
}
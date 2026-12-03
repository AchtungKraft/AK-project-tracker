import { useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import PickerRow from "./PickerRow";

/**
 * Expandable parent/child location rows. Branches with nothing selectable are hidden.
 * Optional: isSelected(l) for multi-select, badgeOf(l) for counts.
 */
export default function LocationTreeRows({ index, can, selectedId, isSelected, badgeOf, onPick }) {
  const [open, setOpen] = useState(() => new Set());
  const toggle = (id) => setOpen((prev) => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n; });

  const memo = new Map();
  const visible = (l, depth = 0) => {
    if (memo.has(l.id)) return memo.get(l.id);
    memo.set(l.id, false); // guards against parent loops
    const v = can(l) || (depth < 20 && index.childrenOf(l.id).some((c) => visible(c, depth + 1)));
    memo.set(l.id, v);
    return v;
  };

  const render = (nodes, depth) => (depth > 20 ? null : nodes.filter((l) => visible(l)).map((l) => {
    const kids = index.childrenOf(l.id).filter((c) => visible(c));
    const isOpen = open.has(l.id);
    const ok = can(l);
    const sub = [l.short_code, kids.length ? `${kids.length} inside` : null, !ok && 'Not available here'].filter(Boolean).join(' · ');
    return (
      <div key={l.id}>
        <PickerRow indent={depth} title={l.location_area || 'Unnamed'} subtitle={sub} muted={!ok} badge={badgeOf?.(l)}
          selected={isSelected ? isSelected(l) : l.id === selectedId} onClick={() => (ok ? onPick(l) : toggle(l.id))}
          trailing={kids.length ? (
            <button type="button" onClick={() => toggle(l.id)} aria-label={isOpen ? 'Collapse' : 'Expand'}
              className="w-14 shrink-0 flex items-center justify-center text-gray-400 border-l border-gray-900 active:bg-gray-800">
              {isOpen ? <ChevronDown className="w-5 h-5" /> : <ChevronRight className="w-5 h-5" />}
            </button>
          ) : null} />
        {isOpen && render(kids, depth + 1)}
      </div>
    );
  }));

  return <>{render(index.roots, 0)}</>;
}
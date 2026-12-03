import { AlertTriangle } from "lucide-react";

/** Items with no owner of their own would follow the tote to its new owner: require an explicit answer. */
export default function InheritedItemsReview({ items, acknowledged, onAcknowledge }) {
  return (
    <div className="rounded-md border border-amber-600/70 bg-amber-950/40 p-3 text-xs text-amber-100 space-y-2">
      <p className="flex items-center gap-1.5 font-semibold text-amber-300"><AlertTriangle className="w-4 h-4" />Items without their own owner</p>
      <p>{items.length} documented {items.length === 1 ? 'item has' : 'items have'} no client or project of {items.length === 1 ? 'its' : 'their'} own and currently {items.length === 1 ? 'shows' : 'show'} under this tote's owner:</p>
      <ul className="list-disc pl-5 text-amber-50 max-h-24 overflow-y-auto">
        {items.slice(0, 12).map((i) => <li key={i.id}>{i.name}</li>)}
        {items.length > 12 && <li>…and {items.length - 12} more</li>}
      </ul>
      <label className="flex items-start gap-2 cursor-pointer">
        <input type="checkbox" checked={acknowledged} onChange={(e) => onAcknowledge(e.target.checked)} className="mt-0.5" />
        <span>These items belong to the new owner. Otherwise cancel and move them to another tote first.</span>
      </label>
      <p className="text-amber-200/70">Item records are not changed either way.</p>
    </div>
  );
}
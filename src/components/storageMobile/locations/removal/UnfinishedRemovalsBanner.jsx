import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Lists location removals that were interrupted, so an administrator can finish them safely. */
export default function UnfinishedRemovalsBanner({ locations, onFinish }) {
  const byId = new Map(locations.map((l) => [l.id, l]));
  // Only the location the removal started from (sublocations removed with it resume through it).
  const roots = locations.filter((l) => l.removal_state === 'removing' && byId.get(l.parent_id)?.removal_state !== 'removing');
  if (!roots.length) return null;
  return (
    <div className="rounded-lg border border-amber-700/60 bg-amber-950/30 p-3 space-y-2">
      <div className="flex items-center gap-2 text-sm font-medium text-amber-200">
        <AlertTriangle className="w-4 h-4" />
        {roots.length === 1 ? '1 location removal did not finish' : `${roots.length} location removals did not finish`}
      </div>
      <p className="text-xs text-amber-200/70">These locations are locked. Finishing moves whatever is left to Unassigned without repeating earlier moves.</p>
      {roots.map((l) => (
        <div key={l.id} className="flex items-center justify-between gap-2">
          <span className="text-sm text-white truncate">{l.location_area}</span>
          <Button size="sm" variant="outline" onClick={() => onFinish(l.id)}>Finish removal</Button>
        </div>
      ))}
    </div>
  );
}
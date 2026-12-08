import { History } from "lucide-react";
import { Button } from "@/components/ui/button";

const ago = (t) => {
  const m = Math.max(0, Math.round((Date.now() - t) / 60000));
  return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`;
};

/** Offers to resume a capture that was interrupted (for example by Safari reloading the page). */
export default function DraftRecoveryPrompt({ draft, busy, onRecover, onDiscard }) {
  const n = draft.photos.length;
  return (
    <div className="rounded-lg border border-amber-700/60 bg-amber-950/30 p-3 space-y-2">
      <div className="flex items-start gap-2 text-sm text-amber-100">
        <History className="w-4 h-4 mt-0.5 shrink-0" />
        <div>
          <p className="font-medium">Interrupted capture found</p>
          <p className="text-xs text-amber-200/80">
            {n} uploaded photo{n === 1 ? '' : 's'}{draft.name?.trim() ? ` · ${draft.name.trim()}` : ''} · {ago(draft.savedAt)}. Not saved to the tote yet.
          </p>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Button onClick={onRecover} disabled={busy} className="h-11 bg-amber-600 hover:bg-amber-500 text-black">Recover</Button>
        <Button variant="outline" onClick={onDiscard} disabled={busy} className="h-11 border-gray-700 text-gray-200">Discard</Button>
      </div>
    </div>
  );
}
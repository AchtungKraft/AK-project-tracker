import { Inbox, Trash2 } from "lucide-react";

/** Per-photo actions in the viewer. Tracked-inventory photos are managed from Parts Tracker. */
export default function PhotoViewerActions({ photo, onAction }) {
  if (!onAction || photo.inventory_linked) return null;
  const btn = "flex-1 h-11 rounded-lg border text-sm font-medium flex items-center justify-center gap-1.5";
  return (
    <div className="shrink-0 flex gap-2 px-3 pt-2 border-t border-white/10" style={{ paddingBottom: 'calc(0.5rem + env(safe-area-inset-bottom, 0px))' }}>
      {photo.group_id && (
        <button type="button" onClick={() => onAction('unsort', photo)} className={`${btn} border-white/20 text-gray-100 active:bg-white/10`}>
          <Inbox className="w-4 h-4" /> Remove from Content
        </button>
      )}
      <button type="button" onClick={() => onAction('delete_photos', photo)} className={`${btn} border-red-800 text-red-300 active:bg-red-950/50`}>
        <Trash2 className="w-4 h-4" /> Delete Photo
      </button>
    </div>
  );
}
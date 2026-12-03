import { Trash2 } from "lucide-react";
import { itemActions } from "../actions/storageActions";
import ActionButtons from "../actions/ActionButtons";
import { EXTRACT_ACTION } from "@/components/inventory/photos/ocr/useExtractText";

/** Item actions from the shared definitions, so they match every other entry point. */
export default function EntryDetailActions({ item, onAction }) {
  // Extract Text opens photo selection: only the photos staff pick are read, never the whole item.
  const actions = [...itemActions({ size: item.photo_count, identified: item.identified, tracked: item.inventory_linked }),
    ...(item.photo_count ? [EXTRACT_ACTION] : [])];
  return (
    <div className="space-y-1.5">
      <ActionButtons actions={actions} onAction={onAction} size="lg" />
      {item.inventory_linked && <p className="text-[11px] text-amber-300">This item is tracked inventory. Move or change its stock from Parts Tracker.</p>}
      <button type="button" onClick={() => onAction('delete_content')}
        className="flex h-11 w-full items-center justify-center gap-1.5 rounded-md border border-red-900/70 text-sm font-medium text-red-300 active:bg-red-950/40">
        <Trash2 className="w-4 h-4" /> Delete Content
      </button>
    </div>
  );
}
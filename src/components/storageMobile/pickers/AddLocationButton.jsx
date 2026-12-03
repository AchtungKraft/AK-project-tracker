import { Plus } from "lucide-react";

/** Secondary picker action: create a location or sublocation without leaving the current workflow. */
export default function AddLocationButton({ onClick }) {
  return (
    <button type="button" onClick={onClick}
      className="w-full h-11 flex items-center justify-center gap-2 rounded-xl border border-dashed border-gray-600 text-sm text-gray-200 active:bg-gray-800">
      <Plus className="w-4 h-4" /> Add Location
    </button>
  );
}
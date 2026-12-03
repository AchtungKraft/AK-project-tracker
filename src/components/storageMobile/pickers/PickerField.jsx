import { ChevronRight } from "lucide-react";

/** Form field that opens a full-screen picker instead of a dropdown. */
export default function PickerField({ label, value, subtitle, placeholder, onOpen, disabled, icon: Icon }) {
  return (
    <div className="text-sm text-gray-300">
      <span>{label}</span>
      <button type="button" disabled={disabled} onClick={onOpen}
        className="mt-1 w-full min-h-[52px] rounded-md border border-gray-700 bg-gray-900 px-3 py-2 text-left flex items-center gap-2 active:bg-gray-800 disabled:opacity-50">
        {Icon && <Icon className="w-4 h-4 text-gray-400 shrink-0" />}
        <div className="flex-1 min-w-0">
          {value ? (
            <>
              <div className="text-white truncate">{value}</div>
              {subtitle && <div className="text-xs text-gray-400 truncate">{subtitle}</div>}
            </>
          ) : <div className="text-gray-500">{placeholder}</div>}
        </div>
        <ChevronRight className="w-4 h-4 text-gray-500 shrink-0" />
      </button>
    </div>
  );
}
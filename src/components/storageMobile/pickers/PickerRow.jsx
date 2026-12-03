import { Check, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

export function PickerSection({ children, sub = false }) {
  return (
    <div className={cn("px-4 pb-1 font-semibold uppercase tracking-wider",
      sub ? "pt-3 text-[10px] text-gray-500" : "pt-5 text-[11px] text-red-400")}>
      {children}
    </div>
  );
}

export function PickerMessage({ loading, children }) {
  return (
    <div className="flex items-center justify-center gap-2 px-6 py-10 text-center text-sm text-gray-400">
      {loading && <Loader2 className="w-4 h-4 animate-spin" />} {children}
    </div>
  );
}

/** One large touch target: prominent title, secondary detail line. */
export default function PickerRow({ title, subtitle, badge, selected, muted, onClick, indent = 0, trailing }) {
  return (
    <div className="flex items-stretch border-b border-gray-900">
      <button type="button" onClick={onClick} style={{ paddingLeft: 16 + indent * 18 }}
        className={cn("flex-1 min-w-0 min-h-[56px] pr-4 py-2 text-left flex items-center gap-3 active:bg-gray-800",
          selected && "bg-red-950/40")}>
        <div className="flex-1 min-w-0">
          <div className={cn("text-[15px] font-medium truncate", muted ? "text-gray-500" : "text-white")}>{title}</div>
          {subtitle && <div className="text-xs text-gray-400 truncate">{subtitle}</div>}
        </div>
        {badge && <span className="shrink-0 rounded-full bg-gray-800 px-2 py-0.5 text-[10px] text-gray-300">{badge}</span>}
        {selected && <Check className="w-4 h-4 text-red-400 shrink-0" />}
      </button>
      {trailing}
    </div>
  );
}
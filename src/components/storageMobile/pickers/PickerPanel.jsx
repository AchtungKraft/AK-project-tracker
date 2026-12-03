import { ArrowLeft, Search, X } from "lucide-react";

/** Full-height picker screen: back, title, search at the top, scrolling results below. */
export default function PickerPanel({ title, query, onQuery, placeholder, onBack, actions, children }) {
  return (
    <div className="flex flex-col h-full min-h-[60vh] bg-gray-950 text-white">
      <div className="flex items-center gap-1 px-2 h-14 border-b border-gray-800 shrink-0">
        <button type="button" onClick={onBack} aria-label="Back"
          className="h-11 w-11 flex items-center justify-center rounded-lg text-gray-300 active:bg-gray-800">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <h3 className="text-base font-semibold truncate">{title}</h3>
      </div>
      <div className="p-3 space-y-2 border-b border-gray-800 shrink-0">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-500 pointer-events-none" />
          <input type="search" value={query} onChange={(e) => onQuery(e.target.value)} placeholder={placeholder}
            autoComplete="off" autoCorrect="off" spellCheck={false}
            className="w-full h-12 rounded-xl bg-gray-900 border border-gray-700 pl-10 pr-11 text-base text-white placeholder:text-gray-500 focus:outline-none focus:border-red-500" />
          {query && (
            <button type="button" onClick={() => onQuery('')} aria-label="Clear search"
              className="absolute right-1 top-1/2 -translate-y-1/2 h-10 w-10 flex items-center justify-center text-gray-400">
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
        {actions}
      </div>
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain pb-8">{children}</div>
    </div>
  );
}
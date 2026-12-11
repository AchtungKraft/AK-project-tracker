import React, { useMemo, useState } from "react";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Search, Package, Loader2 } from "lucide-react";
import { formatCurrencyUSD } from "@/components/supply/pricingHelpers";

/** Searchable list of all active parts; flags whether each already has a source for this vendor. */
export default function POLinePartPicker({ parts, isLoading, vendorSourceByPart, vendorName, onSelect }) {
  const [search, setSearch] = useState("");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return parts.filter((p) => {
      if (!q) return true;
      const src = vendorSourceByPart.get(p.id);
      return p.part_name?.toLowerCase().includes(q)
        || p.vendor_part_number?.toLowerCase().includes(q)
        || src?.vendor_part_number?.toLowerCase().includes(q);
    }).slice(0, 60);
  }, [parts, search, vendorSourceByPart]);

  return (
    <div className="space-y-2 flex flex-col min-h-0">
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
        <Input autoFocus placeholder="Search any part by name or part #..." value={search}
          onChange={(e) => setSearch(e.target.value)} className="pl-9 bg-gray-800 border-gray-700 text-white" />
      </div>
      <div className="space-y-1 overflow-y-auto max-h-[50vh]">
        {isLoading ? (
          <div className="flex justify-center py-8"><Loader2 className="w-5 h-5 animate-spin text-gray-500" /></div>
        ) : filtered.length === 0 ? (
          <p className="text-center text-sm text-gray-500 py-6">No parts found</p>
        ) : filtered.map((part) => {
          const src = vendorSourceByPart.get(part.id);
          return (
            <button key={part.id} type="button" onClick={() => onSelect(part)}
              className="w-full flex items-center gap-3 p-2.5 rounded-lg bg-gray-800/40 border border-gray-700/50 hover:border-gray-500 transition-colors text-left">
              <Package className="w-4 h-4 text-gray-500 shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="text-sm text-white truncate">{part.part_name}</p>
                {(src?.vendor_part_number || part.vendor_part_number) && (
                  <p className="text-xs text-gray-500 truncate">#{src?.vendor_part_number || part.vendor_part_number}</p>
                )}
              </div>
              {src ? (
                <Badge className="bg-green-900/40 text-green-400 border-green-700 text-[10px] shrink-0">{vendorName} source</Badge>
              ) : (
                <Badge className="bg-amber-900/30 text-amber-400 border-amber-700/60 text-[10px] shrink-0">New source</Badge>
              )}
              <span className="text-xs font-mono text-gray-400 shrink-0 w-16 text-right">
                {formatCurrencyUSD(src?.unit_cost || part.cost || 0)}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
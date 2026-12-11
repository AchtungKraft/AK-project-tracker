import React from "react";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";

/** Vendor source details captured with the line: they update (or create) the part's source for this vendor. */
export default function POLineSourceFields({ form, onChange, existingSource, vendorName, isPreferredLocked }) {
  return (
    <div className="space-y-3 rounded-lg border border-gray-700 p-3">
      <p className="text-xs text-gray-400">
        {existingSource
          ? `Updates this part's ${vendorName} source with the cost and details below.`
          : `Creates a new ${vendorName} source for this part with the cost and details below.`}
      </p>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="text-xs text-gray-500 block mb-1">Quantity</label>
          <Input type="number" min={1} step={1} value={form.qty}
            onChange={(e) => onChange("qty", e.target.value)} className="bg-gray-800 border-gray-700 text-white" />
        </div>
        <div>
          <label className="text-xs text-gray-500 block mb-1">Unit cost ($)</label>
          <Input type="number" min={0} step="0.01" value={form.unit_cost} placeholder="0.00"
            onChange={(e) => onChange("unit_cost", e.target.value)} className="bg-gray-800 border-gray-700 text-white" />
        </div>
        <div>
          <label className="text-xs text-gray-500 block mb-1">{vendorName} part #</label>
          <Input value={form.vendor_part_number} placeholder="Optional"
            onChange={(e) => onChange("vendor_part_number", e.target.value)} className="bg-gray-800 border-gray-700 text-white" />
        </div>
        <div>
          <label className="text-xs text-gray-500 block mb-1">Order link</label>
          <Input value={form.order_url} placeholder="Optional"
            onChange={(e) => onChange("order_url", e.target.value)} className="bg-gray-800 border-gray-700 text-white" />
        </div>
      </div>
      <label className="flex items-center gap-2 text-sm text-gray-300 cursor-pointer">
        <Checkbox checked={form.make_preferred || isPreferredLocked} disabled={isPreferredLocked}
          onCheckedChange={(v) => onChange("make_preferred", !!v)} />
        Make {vendorName} the preferred source (updates the part's default cost)
      </label>
    </div>
  );
}
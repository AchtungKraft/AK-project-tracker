import React, { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Plus, Loader2 } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { toast } from "@/components/ui/use-toast";
import { formatCurrencyUSD } from "@/components/supply/pricingHelpers";
import POLinePartPicker from "./POLinePartPicker";
import POLineSourceFields from "./POLineSourceFields";
import POLineDestinationField from "./POLineDestinationField";

/** Add any part to an existing PO, recording the vendor source and cost as the line is added. */
export default function AddPOLineDialog({ po, onClose, onAdded }) {
  const vendorName = po.vendor_name || "Vendor";
  const [part, setPart] = useState(null);
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const { data: parts = [], isLoading } = useQuery({
    queryKey: ["parts-for-manual-po"],
    queryFn: () => base44.entities.Part.filter({ is_active: true, is_archived: false }),
    staleTime: 60000,
  });
  const { data: vendorSources = [] } = useQuery({
    queryKey: ["vendor-sources-for-po", po.vendor_id],
    queryFn: () => base44.entities.PartVendorSource.filter({ vendor_id: po.vendor_id }),
    staleTime: 60000,
  });
  const vendorSourceByPart = useMemo(() => {
    const m = new Map();
    for (const s of vendorSources) if (!m.has(s.part_id) || s.is_active !== false) m.set(s.part_id, s);
    return m;
  }, [vendorSources]);

  const existingSource = part ? vendorSourceByPart.get(part.id) : null;
  const hasNoSources = part && !part.default_vendor_id && !existingSource;

  const selectPart = (p) => {
    const src = vendorSourceByPart.get(p.id);
    setPart(p);
    setError("");
    setForm({
      qty: "1", unit_cost: String(src?.unit_cost || p.cost || ""),
      vendor_part_number: src?.vendor_part_number || "", order_url: src?.order_url || "",
      make_preferred: !!src?.is_preferred, destination: "project", project_id: "", notes: "",
    });
  };
  const update = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const qty = Math.floor(Number(form?.qty) || 0);
  const cost = Number(form?.unit_cost) || 0;
  const valid = part && qty >= 1 && cost > 0 && (form.destination === "stock" || form.project_id);

  const submit = async () => {
    setSaving(true);
    setError("");
    try {
      const res = await base44.functions.invoke("addPurchaseOrderLine", {
        order_id: po.order_id, part_id: part.id, qty, unit_cost: cost,
        destination: form.destination, project_id: form.destination === "project" ? form.project_id : null,
        vendor_part_number: form.vendor_part_number, order_url: form.order_url,
        make_preferred: form.make_preferred || hasNoSources, notes: form.notes,
      });
      if (res.data?.error) throw new Error(res.data.error);
      toast({ title: `Added ${part.part_name} to ${po.po_number}`,
        description: res.data.source_created ? `New ${vendorName} source saved on the part.` : `${vendorName} source updated.` });
      onAdded?.();
      onClose();
    } catch (e) {
      setError(e.response?.data?.error || e.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && !saving && onClose()}>
      <DialogContent className="bg-gray-900 border-gray-700 max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-white flex items-center gap-2">
            <Plus className="w-5 h-5 text-green-400" /> Add Part to {po.po_number}
          </DialogTitle>
        </DialogHeader>

        {!part ? (
          <POLinePartPicker parts={parts} isLoading={isLoading} vendorSourceByPart={vendorSourceByPart}
            vendorName={vendorName} onSelect={selectPart} />
        ) : (
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-3 p-3 bg-gray-800/50 rounded-lg">
              <p className="text-white font-medium">{part.part_name}</p>
              <Button variant="ghost" size="sm" onClick={() => setPart(null)} className="text-gray-400 text-xs shrink-0">Change</Button>
            </div>
            <POLineSourceFields form={form} onChange={update} existingSource={existingSource}
              vendorName={vendorName} isPreferredLocked={hasNoSources} />
            <POLineDestinationField destination={form.destination} projectId={form.project_id}
              onDestination={(v) => update("destination", v)} onProject={(v) => update("project_id", v)} />
            <div>
              <label className="text-xs text-gray-500 block mb-1">Line note</label>
              <Input value={form.notes} placeholder="e.g. Added by vendor on shipment"
                onChange={(e) => update("notes", e.target.value)} className="bg-gray-800 border-gray-700 text-white" />
            </div>
            <p className="text-sm text-gray-400">
              Extended: <span className="font-mono text-white">{formatCurrencyUSD(cost * Math.max(qty, 0))}</span>
            </p>
            {error && <p className="text-sm text-red-400">{error}</p>}
          </div>
        )}

        <DialogFooter className="gap-2 pt-2 border-t border-gray-800">
          <Button variant="outline" onClick={onClose} disabled={saving} className="border-gray-600">Cancel</Button>
          <Button onClick={submit} disabled={!valid || saving} className="bg-green-600 hover:bg-green-700 text-white gap-1">
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />} Add to PO
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
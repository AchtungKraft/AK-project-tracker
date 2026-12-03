import { Building2, FolderKanban, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import PickerField from "@/components/storageMobile/pickers/PickerField";
import CategorySelect from "@/components/inventory/labels/CategorySelect";

const Clear = ({ onClick, label }) => (
  <button type="button" onClick={onClick} className="mt-1 inline-flex items-center gap-1 text-[11px] text-gray-400 hover:text-white"><X className="w-3 h-3" />{label}</button>
);

/** Edit Tote form fields. Location is not here: it changes only through Move Tote. */
export default function EditToteFields({ form, set, categories, categoryMissing, busy, onPick }) {
  return (
    <div className="space-y-4">
      <label className="block text-sm text-gray-300">Tote name
        <Input value={form.name} onChange={(e) => set({ name: e.target.value })} maxLength={100} disabled={busy} className="mt-1 h-11" />
      </label>
      <label className="block text-sm text-gray-300">Description
        <Textarea value={form.description} onChange={(e) => set({ description: e.target.value })} maxLength={2000} rows={2} disabled={busy}
          placeholder="What this tote is for" className="mt-1 bg-gray-900 border-gray-700 text-white" />
      </label>
      <div className="text-sm text-gray-300 space-y-1">
        <span>Sticker category</span>
        <CategorySelect categories={categories} value={categoryMissing ? undefined : form.categoryId} placeholder="Choose a category"
          onChange={(v) => set({ categoryId: v })} className="h-11" />
        {categoryMissing && <p className="text-xs text-amber-400">The saved category no longer exists. Choose one to continue.</p>}
      </div>
      <div>
        <PickerField label="Project" icon={FolderKanban} placeholder="No project" disabled={busy}
          value={form.project?.name} subtitle={form.project?.client} onOpen={() => onPick('project')} />
        {form.project && <Clear label="Remove project" onClick={() => set({ project: null })} />}
      </div>
      <div>
        <PickerField label="Client Account" icon={Building2} placeholder={form.project?.client ? `Uses the project's client (${form.project.client})` : 'No client'}
          disabled={busy} value={form.client?.name} onOpen={() => onPick('client')} />
        {form.client && <Clear label="Remove client" onClick={() => set({ client: null })} />}
      </div>
      <p className="text-[11px] text-gray-500">To change where the tote sits, use Move Tote so the move is recorded in its history.</p>
    </div>
  );
}
import { useState } from "react";
import { Search, X, Building2, FolderKanban } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import OwnerPickerDialog from "./OwnerPickerDialog";
import { categoryKey, hasActiveFilters, EMPTY_FILTERS } from "./containerFilters";

const Chip = ({ children, onClear }) => (
  <span className="inline-flex items-center gap-1 rounded-full bg-red-950/40 border border-red-800/50 px-2 py-0.5 text-[11px] text-red-100">
    {children}
    <button type="button" onClick={onClear} aria-label="Clear filter" className="text-red-300 hover:text-white"><X className="w-3 h-3" /></button>
  </span>
);

/** Tote filters: sticker category, client, project, name / number. */
export default function ContainerFilterBar({ filters, onChange, categories, hasSublocations }) {
  const [picking, setPicking] = useState(null);
  const set = (patch) => onChange({ ...filters, ...patch });
  const cats = categories.filter((c) => c.active !== false);
  const activeCat = cats.find((c) => categoryKey(c) === filters.categoryKey);
  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-1.5">
        <div className="relative flex-1 min-w-[140px]">
          <Search className="absolute left-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-500" />
          <Input value={filters.text} onChange={(e) => set({ text: e.target.value })} placeholder="Tote name or number"
            className="h-8 pl-7 text-xs bg-gray-900/60 border-gray-700" />
        </div>
        <Select value={filters.categoryKey || undefined} onValueChange={(v) => set({ categoryKey: v })}>
          <SelectTrigger className="h-8 w-[150px] text-xs bg-gray-900/60 border-gray-700"><SelectValue placeholder="Any category" /></SelectTrigger>
          <SelectContent collisionPadding={12} className="max-h-[min(20rem,var(--radix-select-content-available-height))]">
            {cats.map((c) => (
              <SelectItem key={categoryKey(c)} value={categoryKey(c)}>
                <span className="flex items-center gap-2"><span className="w-3 h-3 rounded-sm" style={{ backgroundColor: c.color }} />{c.name}</span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button size="sm" variant="outline" onClick={() => setPicking('client')} className="h-8 text-xs gap-1"><Building2 className="w-3.5 h-3.5" />Client</Button>
        <Button size="sm" variant="outline" onClick={() => setPicking('project')} className="h-8 text-xs gap-1"><FolderKanban className="w-3.5 h-3.5" />Project</Button>
        {hasSublocations && (
          <label className="flex items-center gap-1.5 text-[11px] text-gray-400 cursor-pointer">
            <input type="checkbox" checked={filters.includeSub} onChange={(e) => set({ includeSub: e.target.checked })} className="w-3 h-3" />
            Include sublocations
          </label>
        )}
      </div>
      {hasActiveFilters(filters) && (
        <div className="flex flex-wrap items-center gap-1.5">
          {activeCat && <Chip onClear={() => set({ categoryKey: '' })}>{activeCat.name}</Chip>}
          {filters.client && <Chip onClear={() => set({ client: null })}>Client: {filters.client.name}</Chip>}
          {filters.project && <Chip onClear={() => set({ project: null })}>Project: {filters.project.name}</Chip>}
          {filters.text.trim() && <Chip onClear={() => set({ text: '' })}>“{filters.text.trim()}”</Chip>}
          <button type="button" onClick={() => onChange({ ...EMPTY_FILTERS, includeSub: filters.includeSub })} className="text-[11px] text-gray-400 underline hover:text-white">Clear all</button>
        </div>
      )}
      <OwnerPickerDialog kind={picking} selectedId={picking === 'project' ? filters.project?.id : filters.client?.id}
        onClose={() => setPicking(null)}
        onPick={(o) => set(picking === 'project' ? { project: { id: o.id, name: o.name } } : { client: { id: o.id, name: o.name } })} />
    </div>
  );
}
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { Loader2, Printer, Save, Settings2 } from "lucide-react";
import { useToast } from "@/components/ui/use-toast";
import { useIsAdmin } from "@/lib/clientAccounts";
import { toPrintLabel, pendingChanges, markSaved } from "./labelDrafts";
import { paginate } from "./toteLabelDocument";
import { useLocation } from "react-router-dom";
import { useOpenStickerPrint } from "@/components/storageMobile/print/useOpenStickerPrint";
import { saveLabelSettings } from "./useStorageCategories";
import { useQueryClient } from "@tanstack/react-query";
import ToteLabelEditorRow from "./ToteLabelEditorRow";
import ToteLabelPreview from "./ToteLabelPreview";
import CategorySelect from "./CategorySelect";
import StickerCategoriesModal from "./StickerCategoriesModal";

/** Shared configuration + preview + print for single and batch tote labels. */
// printLetter / previewScale are optional overrides used by Storage Mobile; desktop uses the defaults.
export default function ToteLabelStudio({ drafts, onChange, categories, onThermal, printLetter, previewScale }) {
  const { toast } = useToast();
  const location = useLocation();
  // Desktop default: same canonical PDF print page as Storage Mobile (one rendering path).
  const openPdfPrint = useOpenStickerPrint({ title: 'Tote stickers', returnTo: location.pathname + location.search });
  const printLetterFn = printLetter || openPdfPrint;
  const queryClient = useQueryClient();
  const isAdmin = useIsAdmin();
  const [format, setFormat] = useState('letter');
  const [saving, setSaving] = useState(false);
  const [manage, setManage] = useState(false);
  const labels = useMemo(() => drafts.map(d => toPrintLabel(d, categories)), [drafts, categories]);
  const pending = pendingChanges(drafts);
  const printable = drafts.every(d => d.qr_code_value && d.short_code);
  const pages = paginate(labels).length;

  const update = (key, patch) => onChange(drafts.map(d => (d.key === key ? { ...d, ...patch } : d)));
  // Name/category are persisted on the tote or unused label (never only in this screen). Returns false on failure.
  const persist = async (quiet) => {
    if (!pending.length) return true;
    if (pending.some(p => p.container_id && p.name === '')) { toast({ title: 'Tote names cannot be blank', variant: 'destructive' }); return false; }
    setSaving(true);
    try {
      const saved = await saveLabelSettings(pending);
      onChange(markSaved(drafts, saved));
      ['storageContainers', 'storageMobileContainer', 'storageMobileSearch', 'storageMobileRecent']
        .forEach(k => queryClient.invalidateQueries({ queryKey: [k] }));
      if (!quiet) toast({ title: `Saved ${saved.length} sticker${saved.length === 1 ? '' : 's'}` });
      return true;
    } catch (e) { toast({ title: 'Save failed', description: e.message, variant: 'destructive' }); return false; }
    finally { setSaving(false); }
  };
  const print = async () => {
    if (!(await persist(true))) return;
    try {
      if (format === 'thermal') return onThermal();
      if (!printLetterFn(labels)) toast({ title: 'Pop-up blocked', description: 'Allow pop-ups to print labels.', variant: 'destructive' });
    } catch (e) { toast({ title: 'Cannot print', description: e.message, variant: 'destructive' }); }
  };
  const save = () => persist(false);

  return (
    <div className="space-y-3">
      {drafts.length > 1 && (
        <div className="flex items-center gap-2">
          <span className="text-xs text-gray-400 shrink-0">Apply category to all</span>
          <CategorySelect categories={categories} value={undefined} placeholder="Choose…" className="max-w-[14rem]"
            onChange={id => onChange(drafts.map(d => ({ ...d, category_id: id })))} />
        </div>
      )}
      <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
        {drafts.map(d => <ToteLabelEditorRow key={d.key} draft={d} categories={categories} onChange={p => update(d.key, p)} />)}
      </div>
      {isAdmin && (
        <button type="button" onClick={() => setManage(true)} className="text-xs text-indigo-300 flex items-center gap-1">
          <Settings2 className="w-3.5 h-3.5" /> Manage sticker categories
        </button>
      )}
      {isAdmin && <StickerCategoriesModal open={manage} onClose={() => setManage(false)} />}
      {onThermal && (
        <Select value={format} onValueChange={setFormat}>
          <SelectTrigger className="h-9 bg-gray-950 border-gray-700"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="letter">US Letter: 8 × 3.25 in color labels, 3 per page</SelectItem>
            <SelectItem value="thermal">4 × 3 in thermal (existing black-and-white format)</SelectItem>
          </SelectContent>
        </Select>
      )}
      {format === 'letter' && <ToteLabelPreview labels={labels} scale={previewScale} />}
      <div className="flex flex-col sm:flex-row gap-2">
        <Button onClick={print} disabled={!printable || saving} className="flex-1 gap-2">
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Printer className="w-4 h-4" />} Print {drafts.length} label{drafts.length === 1 ? '' : 's'}{format === 'letter' ? ` (${pages} page${pages === 1 ? '' : 's'})` : ''}
        </Button>
        {pending.length > 0 && (
          <Button variant="outline" onClick={save} disabled={saving} className="flex-1 gap-2">
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            Save name/category to {pending.length} sticker{pending.length === 1 ? '' : 's'}
          </Button>
        )}
      </div>
    </div>
  );
}
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { toast } from "@/lib/notify";
import ProjectPickerPanel from "@/components/storageMobile/pickers/ProjectPickerPanel";
import ClientPickerPanel from "@/components/storageMobile/pickers/ClientPickerPanel";
import { useStorageCategories } from "@/components/inventory/labels/useStorageCategories";
import { updateTote, TOTE_QUERY_KEYS } from "@/lib/toteEditApi";
import EditToteFields from "./EditToteFields";
import OwnerChangeConfirm from "./OwnerChangeConfirm";

/** Routine tote editing, separate from printing. `tote` is the Storage Mobile tote summary. */
export default function EditToteDialog({ tote, onClose }) {
  const qc = useQueryClient();
  const [form, setForm] = useState(() => ({
    name: tote.name || '', description: tote.description || '', categoryId: tote.storage_category_id || null,
    project: tote.project_id ? { id: tote.project_id, name: tote.project_name || 'Project', client: tote.project_id && !tote.owner_client_account_id ? tote.client_name : '' } : null,
    client: tote.owner_client_account_id ? { id: tote.owner_client_account_id, name: tote.owner_client_name || 'Client' } : null,
  }));
  const [picking, setPicking] = useState(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const { data: categories = [], isLoading: catsLoading } = useStorageCategories();
  const categoryMissing = !catsLoading && form.categoryId && !categories.some((c) => c.id === form.categoryId);
  const set = (patch) => { setForm((f) => ({ ...f, ...patch })); setConfirming(false); setError(null); };
  const ownerChanged = (form.project?.id || null) !== (tote.project_id || null) || (form.client?.id || null) !== (tote.owner_client_account_id || null);
  const hasOwner = form.project || form.client;

  const save = async () => {
    if (ownerChanged && !confirming) { setConfirming(true); return; }
    setBusy(true); setError(null);
    try {
      await updateTote({
        container_id: tote.id, name: form.name, description: form.description, storage_category_id: form.categoryId,
        ...(ownerChanged ? { project_id: form.project?.id || null, client_account_id: form.client?.id || null, confirm_owner_change: true } : {}),
      });
      TOTE_QUERY_KEYS.forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
      toast.success('Tote saved');
      onClose();
    } catch (e) { setError(e.message); setConfirming(false); }
    finally { setBusy(false); }
  };

  const pickProject = (o) => {
    setPicking(null);
    // A project with its own client: a different separately chosen client would conflict, so clear it.
    set({ project: { id: o.id, name: o.name, client: o.client }, ...(o.client_account_id && form.client && form.client.id !== o.client_account_id ? { client: null } : {}) });
  };

  return (
    <Dialog open onOpenChange={(o) => { if (!o && !busy) onClose(); }}>
      <DialogContent className="bg-gray-950 border-gray-800 text-white max-w-lg w-[calc(100vw-1rem)] max-h-[92dvh] p-0 gap-0 flex flex-col overflow-hidden">
        <DialogTitle className="sr-only">Edit tote</DialogTitle>
        {picking === 'project' ? <ProjectPickerPanel selectedId={form.project?.id} onPick={pickProject} onBack={() => setPicking(null)} />
          : picking === 'client' ? <ClientPickerPanel selectedId={form.client?.id} onPick={(c) => { setPicking(null); set({ client: { id: c.id, name: c.name } }); }} onBack={() => setPicking(null)} />
          : <>
            <div className="p-4 border-b border-gray-800">
              <h2 className="text-lg font-bold">Edit Tote</h2>
              <p className="font-mono text-xs text-red-300">{tote.short_code}</p>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4">
              <EditToteFields form={form} set={set} categories={categories} categoryMissing={categoryMissing} busy={busy} onPick={setPicking} />
              {confirming && <OwnerChangeConfirm from={{ client: tote.client_name, project: tote.project_name }}
                to={{ client: form.client?.name || form.project?.client, project: form.project?.name }} />}
              {error && <p className="text-sm text-red-400">{error}</p>}
            </div>
            <div className="p-4 border-t border-gray-800 flex gap-2" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 16px)' }}>
              <Button variant="outline" onClick={onClose} disabled={busy} className="flex-1 h-11">Cancel</Button>
              <Button onClick={save} disabled={busy || !form.name.trim() || categoryMissing || (ownerChanged && !hasOwner)} className="flex-1 h-11">
                {busy && <Loader2 className="w-4 h-4 animate-spin" />}{confirming ? 'Confirm Change' : 'Save'}
              </Button>
            </div>
            {ownerChanged && !hasOwner && <p className="px-4 pb-3 -mt-2 text-xs text-amber-400">A tote needs a project or a Client Account.</p>}
          </>}
      </DialogContent>
    </Dialog>
  );
}
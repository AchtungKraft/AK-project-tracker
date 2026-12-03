import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2, Trash2 } from "lucide-react";
import { useIsAdmin } from "@/lib/clientAccounts";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { toast } from "@/lib/notify";
import ProjectPickerPanel from "@/components/storageMobile/pickers/ProjectPickerPanel";
import ClientPickerPanel from "@/components/storageMobile/pickers/ClientPickerPanel";
import { useStorageCategories } from "@/components/inventory/labels/useStorageCategories";
import { updateTote, TOTE_QUERY_KEYS } from "@/lib/toteEditApi";
import EditToteFields from "./EditToteFields";
import OwnerChangeConfirm from "./OwnerChangeConfirm";
import InheritedItemsReview from "./InheritedItemsReview";

const OWNER_CODES = ['OWNER_MISMATCH', 'LOCATION_PROJECT_CONFLICT', 'CONTENT_OWNER_CONFLICT'];
/** Put a server error beside the field it concerns. */
const fieldFor = (e) => OWNER_CODES.includes(e.code) || /client|project|owner/i.test(e.message) ? 'owner'
  : /category/i.test(e.message) ? 'category' : /name/i.test(e.message) ? 'name' : 'general';

/** Routine tote editing, separate from printing. `tote` is the Storage Mobile tote summary. */
export default function EditToteDialog({ tote, onClose, onDelete }) {
  const qc = useQueryClient();
  const isAdmin = useIsAdmin();
  const [form, setForm] = useState(() => ({
    name: tote.name || '', description: tote.description || '', categoryId: tote.storage_category_id || null,
    project: tote.project_id ? { id: tote.project_id, name: tote.project_name || 'Project', client: tote.project_id && !tote.owner_client_account_id ? tote.client_name : '' } : null,
    client: tote.owner_client_account_id ? { id: tote.owner_client_account_id, name: tote.owner_client_name || 'Client' } : null,
  }));
  const [picking, setPicking] = useState(null);
  const [confirming, setConfirming] = useState(false);
  const [inherited, setInherited] = useState(null);
  const [ack, setAck] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState({});
  const { data: categories = [], isLoading: catsLoading } = useStorageCategories();
  const categoryMissing = !catsLoading && form.categoryId && !categories.some((c) => c.id === form.categoryId);
  const set = (patch) => { setForm((f) => ({ ...f, ...patch })); setConfirming(false); setInherited(null); setAck(false); setErrors({}); };
  const ownerChanged = (form.project?.id || null) !== (tote.project_id || null) || (form.client?.id || null) !== (tote.owner_client_account_id || null);
  const hasOwner = form.project || form.client;

  const save = async () => {
    if (!form.name.trim()) { setErrors({ name: 'Enter a tote name' }); return; }
    if (ownerChanged && !hasOwner) { setErrors({ owner: 'A tote needs a project or a Client Account' }); return; }
    if (ownerChanged && !confirming) { setConfirming(true); return; }
    setBusy(true); setErrors({});
    try {
      await updateTote({
        container_id: tote.id, name: form.name, description: form.description, storage_category_id: form.categoryId,
        ...(ownerChanged ? { project_id: form.project?.id || null, client_account_id: form.client?.id || null, confirm_owner_change: true, inherited_items_ack: ack } : {}),
      });
      TOTE_QUERY_KEYS.forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
      toast.success('Tote saved');
      onClose();
    } catch (e) {
      if (e.code === 'INHERITED_OWNER_REVIEW') { setInherited(e.items || []); return; }
      setErrors({ [fieldFor(e)]: e.message }); setConfirming(false);
    } finally { setBusy(false); }
  };

  const pickProject = (o) => {
    setPicking(null);
    // A project with its own client: a different separately chosen client would conflict, so clear it.
    set({ project: { id: o.id, name: o.name, client: o.client }, ...(o.client_account_id && form.client && form.client.id !== o.client_account_id ? { client: null } : {}) });
  };
  const blocked = busy || categoryMissing || (inherited && !ack);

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
              <EditToteFields form={form} set={set} categories={categories} categoryMissing={categoryMissing} busy={busy} onPick={setPicking} errors={errors} />
              {confirming && <OwnerChangeConfirm from={{ client: tote.client_name, project: tote.project_name }}
                to={{ client: form.client?.name || form.project?.client, project: form.project?.name }} />}
              {inherited && <InheritedItemsReview items={inherited} acknowledged={ack} onAcknowledge={setAck} />}
              {errors.general && <p className="text-sm text-red-400">{errors.general}</p>}
              {isAdmin && onDelete && (
                <div className="border-t border-gray-800 pt-3">
                  <button type="button" onClick={onDelete} disabled={busy}
                    className="flex h-11 w-full items-center justify-center gap-1.5 rounded-md border border-red-900/70 text-sm font-medium text-red-300 active:bg-red-950/40">
                    <Trash2 className="w-4 h-4" /> Delete Tote / Box
                  </button>
                  <p className="mt-1 text-[11px] text-gray-500">Admins only. Totes with inventory, reservations or pending moves cannot be deleted.</p>
                </div>
              )}
            </div>
            <div className="p-4 border-t border-gray-800 flex gap-2" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 16px)' }}>
              <Button variant="outline" onClick={onClose} disabled={busy} className="flex-1 h-11">Cancel</Button>
              <Button onClick={save} disabled={blocked} className="flex-1 h-11 bg-red-600 hover:bg-red-700 text-white font-semibold">
                {busy && <Loader2 className="w-4 h-4 animate-spin" />}{confirming ? 'Confirm Change' : 'Save'}
              </Button>
            </div>
          </>}
      </DialogContent>
    </Dialog>
  );
}
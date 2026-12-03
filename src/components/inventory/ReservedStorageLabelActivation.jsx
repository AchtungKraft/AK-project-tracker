import { useState } from "react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Loader2, MapPin, PackageCheck, ShieldAlert, FolderKanban, Building2 } from "lucide-react";
import { toast } from "@/lib/notify";
import PickerField from "@/components/storageMobile/pickers/PickerField";
import ProjectPickerPanel from "@/components/storageMobile/pickers/ProjectPickerPanel";
import ClientPickerPanel from "@/components/storageMobile/pickers/ClientPickerPanel";
import LocationBrowser from "@/components/storageMobile/pickers/LocationBrowser";
import { projectSubtitle } from "@/components/storageMobile/pickers/projectPickerModel";
import CategorySelect from "@/components/inventory/labels/CategorySelect";
import { useStorageCategories } from "@/components/inventory/labels/useStorageCategories";

/**
 * Reserved-label activation supports an existing project OR a client-only box.
 * Ownership is always validated and resolved from server records on activation.
 * Project, client and location are chosen in searchable full-screen pickers (location can be scanned).
 */
export default function ReservedStorageLabelActivation({ container, locations = [], onActivated, onCancel }) {
  const [mode, setMode] = useState('project');
  const [project, setProject] = useState(null);
  const [client, setClient] = useState(null);
  const [location, setLocation] = useState(null); // { id, name, parent }
  const [picking, setPicking] = useState(null); // project | client | location
  // Restored from what was saved when the sticker was generated; staff can confirm or change it.
  const [name, setName] = useState(container.name || '');
  const [categoryId, setCategoryId] = useState(container.storage_category_id || null);
  const { data: categories = [], isLoading: catsLoading } = useStorageCategories();
  const categoryMissing = !catsLoading && categoryId && !categories.some((c) => c.id === categoryId);
  const [busy, setBusy] = useState(false);

  const projectId = project?.id || '';
  // Same eligibility as before: shared locations, or this project's own storage.
  const selectable = (l) => !l.project_id || (mode === 'project' && l.project_id === projectId);
  const validOwner = mode === 'project' ? Boolean(project) : Boolean(client);

  const switchMode = (next) => {
    if (busy) return;
    setMode(next); setProject(null); setClient(null); setLocation(null);
  };
  const chooseProject = (o) => {
    const loc = location && locations.find((l) => l.id === location.id);
    if (loc?.project_id && loc.project_id !== o.id) setLocation(null);
    setProject(o); setPicking(null);
  };

  const activate = async () => {
    if (!validOwner || !location || categoryMissing || busy) return;
    setBusy(true);
    try {
      const response = await base44.functions.invoke('storageLabels', {
        action: 'activate', label_id: container.id,
        ...(mode === 'project' ? { project_id: projectId } : { client_account_id: client.id }),
        location_id: location.id, name: name.trim(), storage_category_id: categoryId,
      });
      const result = response?.data || response;
      if (result?.error || !result?.success) throw new Error(result?.error || 'Activation failed');
      if (!result.audit_recorded) toast.warning('Box activated; custody audit needs review.');
      else toast.success(container.short_code + ' activated');
      onActivated?.(result.container);
    } catch (e) { toast.error(e.message || 'Activation failed'); }
    finally { setBusy(false); }
  };

  if (picking === 'project') return <ProjectPickerPanel selectedId={projectId} onPick={chooseProject} onBack={() => setPicking(null)} />;
  if (picking === 'client') return <ClientPickerPanel selectedId={client?.id} onPick={(c) => { setClient(c); setPicking(null); }} onBack={() => setPicking(null)} />;
  if (picking === 'location') {
    return (
      <LocationBrowser allowCreate locations={locations} isSelectable={selectable} selectedId={location?.id} title="Physical location"
        onBack={() => setPicking(null)}
        onPick={(l, path) => { setLocation({ id: l.id, name: l.location_area, parent: path.split(' / ').slice(0, -1).join(' / ') }); setPicking(null); }} />
    );
  }

  return <div className="flex flex-col h-full bg-gray-950 text-white">
    <div className="p-4 border-b border-gray-800">
      <p className="text-green-400 text-xs font-bold uppercase">Unused label recognized</p>
      <h2 className="text-xl font-bold font-mono mt-1">{container.short_code}</h2>
      <p className="text-xs text-gray-400 mt-1">Assign an owner or project and physical location. This never creates stock inventory.</p>
    </div>
    <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4">
      <div className="grid grid-cols-2 gap-2" role="group" aria-label="Box association">
        <Button type="button" size="sm" variant={mode === 'project' ? 'default' : 'outline'} disabled={busy}
          onClick={() => switchMode('project')} className="h-10">Project Box</Button>
        <Button type="button" size="sm" variant={mode === 'client' ? 'default' : 'outline'} disabled={busy}
          onClick={() => switchMode('client')} className="h-10">Client-Only Box</Button>
      </div>
      {mode === 'project' ? <>
        <PickerField label="Project *" icon={FolderKanban} placeholder="Search projects" disabled={busy}
          value={project?.name} subtitle={project && projectSubtitle(project)} onOpen={() => setPicking('project')} />
        {project && !project.client_account_id && <p className="text-xs text-yellow-300 flex items-start gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0" />
          This project has no Client Account; ownership remains unknown. For standalone client-owned property, select Client-Only Box.
        </p>}
      </> : (
        <PickerField label="Client Account *" icon={Building2} placeholder="Search clients" disabled={busy}
          value={client?.name} onOpen={() => setPicking('client')} />
      )}
      <PickerField label="Physical location *" icon={MapPin} placeholder="Search or scan a location" disabled={busy}
        value={location?.name} subtitle={location?.parent} onOpen={() => setPicking('location')} />
      <label className="block text-sm text-gray-300">Tote name (optional)
        <Input value={name} onChange={e => setName(e.target.value)} maxLength={100}
          placeholder="Interior trim and loose hardware" disabled={busy} className="mt-1 h-11" />
      </label>
      <div className="text-sm text-gray-300 space-y-1">
        <span>Sticker category</span>
        <CategorySelect categories={categories} value={categoryMissing ? undefined : categoryId}
          placeholder="Choose a category" onChange={setCategoryId} className="h-11" />
        {categoryMissing && <p className="text-xs text-amber-400">The category saved on this sticker no longer exists. Choose one to continue.</p>}
      </div>
      <div className="border border-gray-800 rounded-md p-3 text-xs text-gray-400 space-y-1">
        <p className="flex gap-1"><MapPin className="w-3.5 h-3.5 shrink-0" />Moving the box does not change its QR code or owner.</p>
        <p className="flex gap-1"><PackageCheck className="w-3.5 h-3.5 shrink-0" />Photographed property stays separate from Parts Tracker stock.</p>
      </div>
    </div>
    <div className="p-4 border-t border-gray-800 space-y-2" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 16px)' }}>
      <Button onClick={activate} disabled={busy || !validOwner || !location || categoryMissing} className="w-full h-12">
        {busy && <Loader2 className="w-4 h-4 mr-2 animate-spin" />} Activate Box
      </Button>
      <Button onClick={onCancel} variant="outline" disabled={busy} className="w-full h-11">Scan Another</Button>
    </div>
  </div>;
}
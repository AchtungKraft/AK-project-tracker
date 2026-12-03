import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import ProjectPickerPanel from "@/components/storageMobile/pickers/ProjectPickerPanel";
import ClientPickerPanel from "@/components/storageMobile/pickers/ClientPickerPanel";

/** The shared searchable client / project pickers, shown in a dialog on desktop. */
export default function OwnerPickerDialog({ kind, selectedId, onPick, onClose }) {
  if (!kind) return null;
  const Panel = kind === 'project' ? ProjectPickerPanel : ClientPickerPanel;
  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="bg-gray-950 border-gray-800 text-white max-w-lg w-[calc(100vw-1rem)] h-[min(640px,88dvh)] p-0 gap-0 flex flex-col overflow-hidden">
        <DialogTitle className="sr-only">{kind === 'project' ? 'Choose a project' : 'Choose a client'}</DialogTitle>
        <Panel selectedId={selectedId} onPick={(o) => { onPick(o); onClose(); }} onBack={onClose} />
      </DialogContent>
    </Dialog>
  );
}
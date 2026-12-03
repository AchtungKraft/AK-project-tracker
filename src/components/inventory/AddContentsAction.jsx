import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ListPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import PropertyIntakeModal from "./PropertyIntakeModal";

/** Existing desktop intake form: document an item by typing (photos optional). Never creates stock. */
export default function AddContentsAction({ container }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const refresh = () => ['storedPropertyContainer', 'storagePhotoGrid', 'storageMobileContainer']
    .forEach((k) => qc.invalidateQueries({ queryKey: [k, container.id] }));
  return (
    <>
      <Button size="sm" variant="ghost" onClick={() => setOpen(true)} className="gap-1.5 h-9 text-sm text-gray-400 hover:text-white">
        <ListPlus className="w-4 h-4" /> Add Contents
      </Button>
      {open && <PropertyIntakeModal container={container} onClose={() => setOpen(false)} onSaved={refresh} />}
    </>
  );
}
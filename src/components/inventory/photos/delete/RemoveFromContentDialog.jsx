import { useMemo, useState } from "react";
import OrganizeSheet from "../organize/OrganizeSheet";
import ReassignNotice, { isBlocked } from "../organize/ReassignNotice";
import { selectionInfo } from "../organize/selectionInfo";
import { useOrganizeRunner } from "../organize/useOrganizeRunner";
import { newOpKey, organizePhotos } from "@/lib/photoOrganizeApi";

const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

/** Remove from Content: the photos leave their item and return to Unsorted. Nothing is deleted. */
export default function RemoveFromContentDialog({ containerId, photos, onClose, onDone }) {
  const [opKey] = useState(newOpKey);
  const info = useMemo(() => selectionInfo(photos), [photos]);
  const { busy, run } = useOrganizeRunner(containerId, onDone);
  return (
    <OrganizeSheet title="Remove from Content" description={`${plural(info.grouped, 'photo')} will return to Unsorted in this tote.`}
      busy={busy} confirmLabel="Remove from Content" confirmDisabled={!info.grouped || isBlocked(info)} onClose={onClose}
      onConfirm={() => run(() => organizePhotos(containerId, { operation: 'unsort', op_key: opKey, photo_ids: photos.map((p) => p.id) }),
        (r) => `Returned ${plural(r.moved, 'photo')} to Unsorted`)}>
      <p className="text-xs text-gray-300">The photos themselves are kept. You can group them again later, or use Undo right after.</p>
      {info.unsorted > 0 && <p className="text-xs text-gray-500">{plural(info.unsorted, 'photo')} already unsorted will be left as is.</p>}
      <ReassignNotice info={info} />
    </OrganizeSheet>
  );
}
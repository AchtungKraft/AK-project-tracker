import PhotoOrganizeDialogs from "@/components/inventory/photos/organize/PhotoOrganizeDialogs";
import ContentMoveDialog from "../move/ContentMoveDialog";
import RemoveFromContentDialog from "@/components/inventory/photos/delete/RemoveFromContentDialog";
import DeletePhotosDialog from "@/components/inventory/photos/delete/DeletePhotosDialog";

const ORGANIZE = { group: 'group', individual: 'separate', separate: 'separate', details: 'details', identify: 'identify' };

/**
 * The canonical workflows behind a selection action. Every screen opens the same dialogs:
 * organizing goes through storagePhotoOrganize, physical moves through storageContentMove.
 */
export default function SelectionDialogs({ tote, dialog, photos, moveEntries, movePhotos, onClose, onDone }) {
  if (!dialog) return null;
  if (dialog === 'move') {
    if (!moveEntries.length && !movePhotos.length) return null;
    return <ContentMoveDialog source={tote} entries={moveEntries} photos={movePhotos} onClose={onClose} onMoved={onDone} />;
  }
  if (dialog === 'unsort' && photos.length) return <RemoveFromContentDialog containerId={tote.id} photos={photos} onClose={onClose} onDone={onDone} />;
  if (dialog === 'delete_photos' && photos.length) return <DeletePhotosDialog containerId={tote.id} photos={photos} onClose={onClose} onDone={onDone} />;
  const mode = ORGANIZE[dialog];
  if (!mode || !photos.length) return null;
  return <PhotoOrganizeDialogs key={dialog} containerId={tote.id} dialog={mode} photos={photos} onClose={onClose} onDone={onDone} />;
}
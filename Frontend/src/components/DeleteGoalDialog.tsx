import ModalBackdrop from './ui/ModalBackdrop';
import Spinner from './ui/Spinner';

interface DeleteGoalDialogProps {
  title: string;
  text: string;
  isDeleting: boolean;
  onDelete: () => void;
  onClose: () => void;
}

function DeleteGoalDialog({ title, text, isDeleting, onDelete, onClose }: DeleteGoalDialogProps) {
  return (
    <dialog className="modal modal-bottom sm:modal-middle modal-open">
      <div className="modal-box max-w-md">
        <h3 className="font-bold text-lg mb-2">{title}</h3>
        <p className="text-base-content/70 mb-4">{text}</p>
        <div className="modal-action">
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={isDeleting}>
            Cancel
          </button>
          <button type="button" className="btn btn-error" onClick={onDelete} disabled={isDeleting}>
            {isDeleting ? (
              <>
                <Spinner size="sm" />
                Deleting...
              </>
            ) : (
              'Delete goal'
            )}
          </button>
        </div>
      </div>
      <ModalBackdrop onClose={onClose} disabled={isDeleting} />
    </dialog>
  );
}

export default DeleteGoalDialog;

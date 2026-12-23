import { useEffect } from 'react';

/**
 * Backdrop for a modal built from `<div className="modal modal-open">`.
 * That markup has no native dialog behavior.
 * This closes it on Escape too.
 * Prefer the shared `Modal` for new dialogs.
 */
function ModalBackdrop({ onClose }: { onClose: () => void }) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div className="modal-backdrop">
      <button type="button" tabIndex={-1} onClick={onClose}>
        Close
      </button>
    </div>
  );
}

export default ModalBackdrop;

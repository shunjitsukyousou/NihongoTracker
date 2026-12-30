import { useRef } from 'react';
import { useEscape } from '../../hooks/useEscape';

interface ModalBackdropProps {
  onClose: () => void;
  /** True while the dialog must stay open, such as during a request. */
  disabled?: boolean;
}

/**
 * Backdrop for a modal built from `modal modal-open`.
 * That markup has no native dialog behavior.
 * This closes it on Escape too.
 * Prefer the shared `Modal` for new dialogs.
 */
function ModalBackdrop({ onClose, disabled = false }: ModalBackdropProps) {
  const ref = useRef<HTMLDivElement>(null);
  useEscape(() => !disabled && onClose(), true, ref);

  return (
    // The dialog has a button with this name, and Escape does the same.
    <div ref={ref} className="modal-backdrop" aria-hidden="true">
      <button type="button" tabIndex={-1} onClick={onClose} disabled={disabled}>
        Close
      </button>
    </div>
  );
}

export default ModalBackdrop;

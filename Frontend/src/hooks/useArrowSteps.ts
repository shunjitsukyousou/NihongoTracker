import { useEffect, useRef, type RefObject } from 'react';

const STEPS: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1 };

/**
 * Goes through the pictures of an open dialog with the left and right arrow keys.
 * `part` is an element of the dialog. Its keys stop while another dialog is open.
 */
export function useArrowSteps(step: (delta: number) => void, isOpen: boolean, part: RefObject<HTMLElement | null>) {
  const latest = useRef(step);
  useEffect(() => {
    latest.current = step;
  });
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const delta = STEPS[event.key];
      // Alt with an arrow goes back or forward in the app.
      if (!delta || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const hasOtherDialog = [...document.querySelectorAll('dialog[open], dialog.modal-open')].some(
        (dialog) => !dialog.contains(part.current)
      );
      if (hasOtherDialog) return;
      event.preventDefault();
      latest.current(delta);
    };
    // A click on the picture takes the focus out of the dialog, so the dialog itself does not get each key.
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, part]);
}

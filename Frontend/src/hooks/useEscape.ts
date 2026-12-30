import { useEffect, useRef, type RefObject } from 'react';

type Layer = { close: () => void; part?: RefObject<HTMLElement | null> };

/** The open dialogs without native behavior, with the newest one last. */
const layers: Layer[] = [];

function onKeyDown(event: KeyboardEvent) {
  // The input method uses Escape while it converts Japanese or Chinese text.
  if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing) return;
  const top = layers[layers.length - 1];
  // A native dialog above this one closes itself.
  const isCovered = [...document.querySelectorAll('dialog:modal')].some(
    (dialog) => !dialog.contains(top.part?.current ?? null)
  );
  if (isCovered) return;
  // Without this, a native dialog around this one closes too.
  event.preventDefault();
  top.close();
}

/**
 * Closes a dialog that `showModal()` did not open with Escape. Only the newest open one closes.
 * `part` is an element of the dialog. Give it when the dialog can be inside a native one.
 */
export function useEscape(onClose: () => void, isOpen = true, part?: RefObject<HTMLElement | null>) {
  const latest = useRef(onClose);
  useEffect(() => {
    latest.current = onClose;
  });
  useEffect(() => {
    if (!isOpen) return;
    const layer = { close: () => latest.current(), part };
    if (layers.push(layer) === 1) window.addEventListener('keydown', onKeyDown);
    return () => {
      layers.splice(layers.indexOf(layer), 1);
      if (layers.length === 0) window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, part]);
}

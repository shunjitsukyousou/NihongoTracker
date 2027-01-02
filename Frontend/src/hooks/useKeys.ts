import { useEffect, useRef } from 'react';
import { findKey, type PageKey } from '../utils/keys';

/** The keys of each mounted screen, for the list that ? opens. */
const mounted = new Set<() => PageKey[]>();

export const currentKeys = () => [...mounted].flatMap((read) => read());

/** If a field, a list, a menu, or a dialog gets the plain keys now. */
export const belongsToPart = (target: HTMLElement) =>
  Boolean(
    target.closest('input, textarea, select, [contenteditable="true"]') ||
      document.querySelector('dialog[open], [role="menu"], [role="listbox"]'),
  );

/** Gives a page its keys, and puts them in the list. A key in a field, a list, a menu, or a dialog belongs to it. */
export function useKeys(keys: PageKey[]) {
  const latest = useRef(keys);
  useEffect(() => {
    latest.current = keys;
  });
  useEffect(() => {
    const read = () => latest.current;
    const onKey = (event: KeyboardEvent) => {
      const key = findKey(read(), event);
      if (!key) return;
      const target = event.target as HTMLElement;
      // Space opens the list of a focused button.
      const isTaken = belongsToPart(target) || (event.key === ' ' && target.closest('[aria-haspopup]'));
      if (isTaken && !key.key.startsWith('mod+')) return;
      // Space also presses the button that has the focus.
      event.preventDefault();
      key.run();
    };
    mounted.add(read);
    window.addEventListener('keydown', onKey);
    return () => {
      mounted.delete(read);
      window.removeEventListener('keydown', onKey);
    };
  }, []);
}

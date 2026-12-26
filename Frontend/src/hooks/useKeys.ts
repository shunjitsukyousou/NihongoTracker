import { useEffect, useRef } from 'react';
import { findKey, type PageKey } from '../utils/keys';

/** The keys of each mounted screen, for the list that ? opens. */
const mounted = new Set<() => PageKey[]>();

export const currentKeys = () => [...mounted].flatMap((read) => read());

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
      const belongsToPart =
        target.closest('input, textarea, select, [contenteditable="true"]') ||
        document.querySelector('dialog[open], [role="menu"], [role="listbox"]') ||
        // Space opens the list of a focused button.
        (event.key === ' ' && target.closest('[aria-haspopup]'));
      if (belongsToPart && !key.key.startsWith('mod+')) return;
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

import { useEffect, useRef } from 'react';

/** The keys of a screen on the desktop. A key in a field, a list, a menu, or a dialog belongs to it. */
export function useKeys(actions: Record<string, () => void>) {
  const latest = useRef(actions);
  useEffect(() => {
    latest.current = actions;
  });
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      if (target.closest('input, textarea, select') || document.querySelector('dialog[open], [role="menu"], [role="listbox"]')) return;
      // Space opens the list of a focused button.
      if (event.key === ' ' && target.closest('[aria-haspopup]')) return;
      const action = latest.current[event.key.toLowerCase()];
      if (!action) return;
      // Space also presses the button that has the focus.
      event.preventDefault();
      action();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}

import { useCallback, useState } from 'react';

/** The place of the open popover, and the tile that it belongs to. */
export function useTilePopover() {
  const [popover, setPopover] = useState<{ key: string; rect: DOMRect } | null>(null);
  const show = useCallback((key: string, anchor: HTMLElement | null) => {
    if (!anchor) return;
    setPopover((prev) =>
      prev?.key === key
        ? null // tapping the same item's button again closes it
        : { key, rect: anchor.getBoundingClientRect() }
    );
  }, []);
  const hide = useCallback(() => setPopover(null), []);
  return { popover, show, hide };
}

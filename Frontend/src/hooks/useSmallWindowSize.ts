import { useEffect } from 'react';
import { resizeSmallWindowFn } from '../api/smallWindowApi';
import { isBareWindow } from '../utils/smallWindow';

const WIDTHS = { bar: 270, offer: 270, card: 320 };
const HEIGHTS = { bar: 44, offer: 80, card: 220 };
/** The strip above a card, which replaces the title bar of the system. */
const STRIP = 28;

/** Gives the small window the size of its content: the bar, the bar with a break to take, or a card with buttons. */
export function useSmallWindowSize(kind: keyof typeof WIDTHS) {
  useEffect(() => {
    const height = HEIGHTS[kind] + (kind === 'card' && isBareWindow() ? STRIP : 0);
    // The window then keeps its size. The user can still use the page.
    resizeSmallWindowFn(WIDTHS[kind], height).catch(() => undefined);
  }, [kind]);
}

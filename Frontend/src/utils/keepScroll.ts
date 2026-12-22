import type { Location, NavigationType } from 'react-router-dom';

/** The options of a navigation that changes only a filter of the page, so the page does not move. */
export const KEEP_SCROLL = { replace: true, state: { keepsScroll: true } };

/** The state stays in the history, so a later Back to this entry restores its position as usual. */
export const keepsScroll = (state: Location['state'], type: `${NavigationType}`) =>
  type === 'REPLACE' && Boolean(state?.keepsScroll);

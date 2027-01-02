import { create } from 'zustand';
import type { IMediaDocument } from '../types';
import { mediaSelectionKey } from '../utils/immersionList';

/** What each card knows about its title. */
export type CardTitle = Pick<IMediaDocument, 'type' | 'contentId' | 'title'>;

interface TitleSelectionState {
  /** The chosen titles by `mediaSelectionKey`, in the order of the choice. */
  titles: ReadonlyMap<string, CardTitle>;
  /** While a change of the titles runs, the choice stays as it is. */
  isBusy: boolean;
  /** The page has a bar for the chosen titles, so the one of `TitleSelection` stays hidden. */
  hasOwnBar: boolean;
  toggle: (title: CardTitle) => void;
  add: (titles: CardTitle[]) => void;
  /** Replaces the choice, such as while the box of the pointer changes. */
  choose: (titles: ReadonlyMap<string, CardTitle>) => void;
  remove: (keys: string[]) => void;
  clear: () => void;
  setBusy: (isBusy: boolean) => void;
  setHasOwnBar: (hasOwnBar: boolean) => void;
}

/** The titles that the owner chose with Shift, or with "Select titles" in the list. */
export const useTitleSelection = create<TitleSelectionState>((set) => ({
  titles: new Map(),
  isBusy: false,
  hasOwnBar: false,
  toggle: (title) =>
    set(({ titles, isBusy }) => {
      if (isBusy) return {};
      const next = new Map(titles);
      if (!next.delete(mediaSelectionKey(title))) next.set(mediaSelectionKey(title), title);
      return { titles: next };
    }),
  add: (added) =>
    set(({ titles, isBusy }) =>
      isBusy ? {} : { titles: new Map([...titles, ...added.map((title) => [mediaSelectionKey(title), title] as const)]) }),
  choose: (titles) => set(({ isBusy }) => (isBusy ? {} : { titles })),
  remove: (keys) => set(({ titles }) => ({ titles: new Map([...titles].filter(([key]) => !keys.includes(key))) })),
  clear: () => set(({ titles }) => (titles.size === 0 ? {} : { titles: new Map() })),
  setBusy: (isBusy) => set({ isBusy }),
  setHasOwnBar: (hasOwnBar) => set({ hasOwnBar }),
}));

/** The cards on the page, for the box that the owner draws with Shift. */
export const titleCards = new Map<HTMLElement, CardTitle>();

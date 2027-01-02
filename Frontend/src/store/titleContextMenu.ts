import { useCallback, type MouseEvent, type RefObject } from 'react';
import { create } from 'zustand';
import { mediaSelectionKey } from '../utils/immersionList';
import { titleCards, useTitleSelection, type CardTitle } from './titleSelection';

export type { CardTitle };

export interface TitleMenuPlace {
  title: CardTitle;
  /** The menu is for all chosen titles, because the card is one of them. */
  isForSelection: boolean;
  x: number;
  y: number;
  /** Gets the focus back when the menu closes. */
  card: HTMLElement;
}

interface TitleContextMenuState {
  /** Stays after the menu closes, because a dialog of the title can still be open. */
  place: TitleMenuPlace | null;
  isOpen: boolean;
  show: (place: TitleMenuPlace) => void;
  close: () => void;
}

export const useTitleContextMenuStore = create<TitleContextMenuState>((set) => ({
  place: null,
  isOpen: false,
  show: (place) => set({ place, isOpen: true }),
  close: () => set({ isOpen: false }),
}));

/** True when the owner chose this title and at least one more. */
export function isChosenWithOthers(title: CardTitle): boolean {
  const { titles } = useTitleSelection.getState();
  return titles.size > 1 && titles.has(mediaSelectionKey(title));
}

/**
 * Opens the menu of a title with the right mouse button, and chooses the title with Shift and a click.
 * Use `isMarked` to mark the card. `ref` lets the box of `TitleSelection` find the card.
 * `focusAfter` gets the focus when the menu closes. The default is the card.
 */
export function useTitleContextMenu(title: CardTitle, focusAfter?: RefObject<HTMLElement | null>) {
  const key = mediaSelectionKey(title);
  const isOpen = useTitleContextMenuStore(({ place, isOpen }) => isOpen && !!place && mediaSelectionKey(place.title) === key);
  const isChosen = useTitleSelection(({ titles }) => titles.has(key));
  const ref = useCallback(
    (card: HTMLElement | null) => {
      if (!card) return undefined;
      titleCards.set(card, title);
      return () => void titleCards.delete(card);
    },
    [title]
  );
  const onContextMenu = (event: MouseEvent<HTMLElement>) => {
    event.preventDefault();
    useTitleContextMenuStore.getState().show({
      title,
      // A row without `ref`, such as one of the search, does not show the choice.
      isForSelection: titleCards.has(event.currentTarget) && isChosenWithOthers(title),
      x: event.clientX,
      y: event.clientY,
      card: focusAfter?.current ?? event.currentTarget,
    });
  };
  const onClick = (event: MouseEvent<HTMLElement>) => {
    if (!event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) return;
    // Without this, the browser opens the link in a new window.
    event.preventDefault();
    useTitleSelection.getState().toggle(title);
  };
  return { isOpen, isMarked: isOpen || isChosen, ref, onContextMenu, onClick };
}

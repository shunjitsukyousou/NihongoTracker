import type { MouseEvent } from 'react';
import { create } from 'zustand';
import type { IMediaDocument } from '../types';
import { mediaSelectionKey } from '../utils/immersionList';

/** What each card knows about its title. */
export type CardTitle = Pick<IMediaDocument, 'type' | 'contentId' | 'title'>;

export interface TitleMenuPlace {
  title: CardTitle;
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

/** Opens the menu of a title with the right mouse button. Use `isOpen` to mark the card. */
export function useTitleContextMenu(title: CardTitle) {
  const key = mediaSelectionKey(title);
  const isOpen = useTitleContextMenuStore(({ place, isOpen }) => isOpen && !!place && mediaSelectionKey(place.title) === key);
  const onContextMenu = (event: MouseEvent<HTMLElement>) => {
    event.preventDefault();
    useTitleContextMenuStore.getState().show({ title, x: event.clientX, y: event.clientY, card: event.currentTarget });
  };
  return { isOpen, onContextMenu };
}

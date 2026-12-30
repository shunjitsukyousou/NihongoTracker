import { create } from 'zustand';
import type { IMediaDocument } from '../types';

export interface FinishedTitle {
  type: IMediaDocument['type'];
  contentId: string;
  /** The language in which the owner finished it. */
  language?: string | null;
}

interface FinishCardState {
  /** The titles that the owner finished a moment ago. The card shows the first one. */
  waiting: FinishedTitle[];
  add: (title: FinishedTitle) => void;
  /** The card is closed, or the log that finished the title is gone. */
  drop: (contentId: string) => void;
}

/** Several logs in a row can finish several titles, so each title waits for its card. */
export const useFinishCardStore = create<FinishCardState>((set) => ({
  waiting: [],
  add: (title) => set(({ waiting }) => ({ waiting: [...waiting, title] })),
  drop: (contentId) => set(({ waiting }) => ({ waiting: waiting.filter((title) => title.contentId !== contentId) })),
}));

/** Shows the card when the answer of the server says that a change finished the title. */
export function offerFinishCard(
  isFinishedNow: boolean | undefined,
  type: string,
  contentId: string | undefined,
  language: string | null | undefined,
) {
  if (isFinishedNow && contentId) useFinishCardStore.getState().add({ type: type as FinishedTitle['type'], contentId, language });
}

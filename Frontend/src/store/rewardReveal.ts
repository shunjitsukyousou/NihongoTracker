import { create } from 'zustand';

/** A card of the reveal animation. A record, a milestone, and an achievement use the same card. */
export interface RevealCard {
  id: string;
  /** What the owner got, such as "New record". */
  heading: string;
  name: string;
  /** The small line below the name. */
  badge?: string;
  description: string;
  note?: string;
  icon: string;
  color: string;
  /** How much the card celebrates. It sets the sound and the confetti. */
  size: 'small' | 'medium' | 'large' | 'huge';
}

interface RewardRevealState {
  queue: RevealCard[];
  /** While true the reveal stays hidden, because the animation of a log is on the screen. */
  suspended: boolean;
  add: (cards: RevealCard[]) => void;
  setSuspended: (suspended: boolean) => void;
  close: () => void;
}

export const useRewardRevealStore = create<RewardRevealState>((set) => ({
  queue: [],
  suspended: false,
  add: (cards) =>
    set(({ queue }) => {
      const known = new Set(queue.map(({ id }) => id));
      const fresh = cards.filter(({ id }) => !known.has(id));
      return fresh.length ? { queue: [...queue, ...fresh] } : {};
    }),
  setSuspended: (suspended) => set({ suspended }),
  close: () => set({ queue: [] }),
}));

import { create } from 'zustand';
import type { ILogCelebration, INamedLevelUp } from '../types';

interface LogCelebrationState {
  pending: ILogCelebration | null;
  celebrate: (payload?: ILogCelebration) => void;
  close: () => void;
}

/** Two logs that arrive together can both tell the same level, so each name comes once. */
export function joinLevelUps(first: INamedLevelUp[] = [], second: INamedLevelUp[] = []): INamedLevelUp[] {
  const joined = new Map(first.map((up) => [up.name, up]));
  for (const up of second) {
    const known = joined.get(up.name);
    joined.set(up.name, known ? { ...up, from: Math.min(known.from, up.from) } : up);
  }
  return [...joined.values()];
}

export const useLogCelebrationStore = create<LogCelebrationState>((set) => ({
  pending: null,

  celebrate: (payload) =>
    set((state) => {
      if (!payload) return state;
      if (!state.pending || state.pending.name !== payload.name) return { pending: payload };
      // Coalesce rapid-fire logs (playlist batches): accumulate XP, keep the
      // freshest snapshot of everything else, and preserve the earliest
      // level-up bounds so it still animates from→to across the whole batch.
      const merged: ILogCelebration = {
        ...payload,
        levelUps: joinLevelUps(state.pending.levelUps, payload.levelUps),
        xpGained: state.pending.xpGained + payload.xpGained,
        levelUp:
          state.pending.levelUp || payload.levelUp
            ? {
                from:
                  state.pending.levelUp?.from ??
                  payload.levelUp?.from ??
                  payload.xp.level,
                to: payload.levelUp?.to ?? state.pending.levelUp?.to ?? payload.xp.level,
              }
            : undefined,
      };
      if (merged.levelUp && merged.levelUp.to <= merged.levelUp.from) {
        merged.levelUp = undefined;
      }
      return { pending: merged };
    }),

  close: () => set({ pending: null }),
}));

/** Push a celebration from anywhere (API layer, mutations, …). */
export function celebrateLog(payload?: ILogCelebration) {
  if (!payload) return;
  useLogCelebrationStore.getState().celebrate(payload);
}

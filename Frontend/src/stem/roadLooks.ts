import type { StopState } from './roadmap';

/** How a stop of the road looks. A skill shows its state, and a module shows how much of it is done. */
export type Look = StopState | 'progress' | 'untouched';

/** The road behind the user, and each solid stop. White text on it has enough contrast. */
export const DONE_COLOR = 'color-mix(in oklab, var(--color-accent) 48%, var(--color-base-100))';

const QUIET = 'color-mix(in oklab, var(--color-base-content) 35%, var(--color-base-100))';

export const LOOKS: Record<Look, { label: string; ring: string; isQuiet?: boolean }> = {
  solid: { label: 'Solid', ring: DONE_COLOR },
  fading: { label: 'Fading', ring: 'var(--color-warning)' },
  learning: { label: 'Learning', ring: 'var(--color-info)' },
  ready: { label: 'Ready', ring: 'var(--color-base-content)' },
  later: { label: 'Needs others first', ring: QUIET, isQuiet: true },
  progress: { label: 'In progress', ring: QUIET },
  untouched: { label: 'Not started', ring: QUIET, isQuiet: true },
};

export const SKILL_LOOKS: Look[] = ['solid', 'fading', 'learning', 'ready', 'later'];
export const MODULE_LOOKS: Look[] = ['solid', 'progress', 'untouched'];

export const isPassed = (look: Look) => look === 'solid' || look === 'fading';

export function moduleLook(done: number, all: number): Look {
  return done === all ? 'solid' : done ? 'progress' : 'untouched';
}

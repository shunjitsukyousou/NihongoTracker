import { create } from 'zustand';
import {
  changeProblemTimer,
  countCrash,
  getSessionState,
  isProblemTimer,
  pauseSession,
  pauseTimerAt,
  pauseTimerAtCrash,
  resumeSession,
  resumeTimerAfter,
  startProblemTimer,
  startSession,
  stopSession,
  type Crash,
  type SessionStartInput,
  type SessionTimerState,
} from '../utils/sessionTimer';

interface SessionTimerStore {
  state: SessionTimerState | null;
  ready: boolean;
}

/**
 * Mirror of the session timer. The state in localStorage is the source of truth,
 * so this store is not persisted.
 */
export const useSessionTimerStore = create<SessionTimerStore>(() => ({
  state: null,
  ready: false,
}));

/** The active immersion session. */
export const useImmersionSession = () =>
  useSessionTimerStore(({ state }) => (isProblemTimer(state) ? null : state));

/** The active STEM problem timer. */
export const useProblemTimer = () =>
  useSessionTimerStore(({ state }) => (isProblemTimer(state) ? state : null));

function apply(state: SessionTimerState | null) {
  useSessionTimerStore.setState({ state, ready: true });
  return state;
}

/** Read the state. Stop a session that belongs to another account. */
export function syncSessionTimer(userId: string | undefined) {
  const state = getSessionState();
  if (state && userId && state.userId !== userId) {
    return apply(stopSession());
  }
  return apply(userId ? state : null);
}

export function startSessionTimer(input: SessionStartInput) {
  return apply(startSession(input));
}

export function startStemTimer(input: Parameters<typeof startProblemTimer>[0]) {
  return apply(startProblemTimer(input));
}

export function changeStemTimer(update: Parameters<typeof changeProblemTimer>[0]) {
  return apply(changeProblemTimer(update));
}

export function pauseSessionTimer() {
  return apply(pauseSession());
}

export function pauseForBreak(at: number) {
  return apply(pauseTimerAt(at));
}

export function resumeAfterBreak(at: number) {
  return apply(resumeTimerAfter(at));
}

export function pauseForCrash(crash: Crash) {
  return apply(pauseTimerAtCrash(crash));
}

export function countCrashTime(crash: Crash) {
  return apply(countCrash(crash));
}

export function resumeSessionTimer() {
  return apply(resumeSession());
}

export function stopSessionTimer() {
  return apply(stopSession());
}

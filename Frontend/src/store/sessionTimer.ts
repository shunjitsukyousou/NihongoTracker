import { create } from 'zustand';
import {
  changeProblemTimer,
  getSessionState,
  isProblemTimer,
  pauseSession,
  refreshSession,
  resumeSession,
  startProblemTimer,
  startSession,
  stopSession,
  type SessionStartInput,
  type SessionTimerState,
} from '../native/sessionTimer';

interface SessionTimerStore {
  state: SessionTimerState | null;
  ready: boolean;
}

/**
 * Mirror of the session timer. The state of the phone or of localStorage is the source of truth,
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
export async function syncSessionTimer(userId: string | undefined) {
  const state = await getSessionState();
  if (state && userId && state.userId !== userId) {
    return apply(await stopSession());
  }
  return apply(userId ? state : null);
}

export async function startSessionTimer(input: SessionStartInput) {
  return apply(await startSession(input));
}

export async function startStemTimer(input: Parameters<typeof startProblemTimer>[0]) {
  return apply(await startProblemTimer(input));
}

export async function changeStemTimer(update: Parameters<typeof changeProblemTimer>[0]) {
  return apply(await changeProblemTimer(update));
}

export async function pauseSessionTimer() {
  return apply(await pauseSession());
}

export async function resumeSessionTimer() {
  return apply(await resumeSession());
}

export async function stopSessionTimer() {
  return apply(await stopSession());
}

export async function refreshSessionTimer() {
  return apply(await refreshSession());
}

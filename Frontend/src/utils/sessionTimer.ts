import { pauseAt, readTimer, resumeAt, type ProblemTimer } from '../stem/problemTimer';
import type { IMediaDocument } from '../types';
import type { TargetSource } from './sessionTarget';

/** The media fields that the session keeps to prefill the log. */
export type SessionMedia = Pick<
  IMediaDocument,
  | 'contentId'
  | 'type'
  | 'title'
  | 'originalLanguage'
  | 'contentImage'
  | 'coverImage'
  | 'isAdult'
  | 'isAdultImage'
  | 'episodes'
  | 'episodeDuration'
  | 'runtime'
  | 'volumes'
>;

/** An immersion session. */
export interface ImmersionSession {
  /** Sessions of an older version have no kind. */
  kind?: 'immersion';
  userId: string;
  title: string;
  media: SessionMedia;
  /** The language that the owner chose for the title. Without one, the log form suggests it. */
  language?: string;
  /** Time counted before the current run, in milliseconds. */
  accumulatedMs: number;
  /** Start of the current run (epoch milliseconds), or null while paused. */
  runningSince: number | null;
  startedAt: number;
  /** The moment of the pause that runs now. Sessions of an older version have none. */
  pausedAt?: number;
  /** The time of the run before that pause, in milliseconds. */
  lastRunMs?: number;
}

/** The one session of this browser. */
export type SessionTimerState = ImmersionSession | ProblemTimer;

export const isProblemTimer = (state: SessionTimerState | null): state is ProblemTimer =>
  state?.kind === 'stem';

/** The screen of a session. */
export const sessionRoute = (state: SessionTimerState | null) =>
  isProblemTimer(state) ? '/stem/session' : '/session';

export interface SessionStartInput {
  userId: string;
  title: string;
  media: SessionMedia;
  language?: string;
}

const KEY = 'nihongo:session-timer';
const listeners = new Set<() => void>();

function parseState(raw: string | null): SessionTimerState | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as SessionTimerState;
    const isValid = isProblemTimer(value) ? Array.isArray(value.events) : Boolean(value?.media?.contentId);
    return isValid ? value : null;
  } catch {
    return null;
  }
}

export function getSessionState() {
  try {
    return parseState(localStorage.getItem(KEY));
  } catch {
    return null;
  }
}

function write(state: SessionTimerState | null) {
  try {
    if (state) localStorage.setItem(KEY, JSON.stringify(state));
    else localStorage.removeItem(KEY);
  } catch {
    /* Storage can be unavailable. The timer then lasts until reload. */
  }
  listeners.forEach((listener) => listener());
  return state;
}

export function sessionElapsedMs(state: ImmersionSession, now = Date.now()) {
  const accumulated = Math.max(0, state.accumulatedMs || 0);
  if (!state.runningSince) return accumulated;
  return accumulated + Math.max(0, now - state.runningSince);
}

/** An immersion session for its target. Nobody counts its characters. */
export const sessionTargetSource = (session: ImmersionSession, seconds: number): TargetSource => ({
  session: `timer:${session.startedAt}`,
  amounts: { minutes: seconds / 60 },
});

export function startSession(input: SessionStartInput) {
  const now = Date.now();
  return write({ ...input, accumulatedMs: 0, runningSince: now, startedAt: now });
}

export function startProblemTimer(input: Omit<ProblemTimer, 'kind' | 'startedAt' | 'events'>) {
  return write({ ...input, kind: 'stem', startedAt: Date.now(), events: [] });
}

/** Changes the problem timer from its newest state, also when another window changed it a moment ago. */
export function changeProblemTimer(update: (timer: ProblemTimer) => ProblemTimer) {
  const timer = getSessionState();
  if (!isProblemTimer(timer)) return timer;
  const next = update(timer);
  return next === timer ? timer : write(next);
}

export function isTimerRunning(state: SessionTimerState | null) {
  if (!state) return false;
  return isProblemTimer(state) ? !readTimer(state, state.startedAt).isPaused : Boolean(state.runningSince);
}

/** Pauses any timer at the start of a break. A run that started after it stays. */
export function pauseTimerAt(at: number) {
  const state = getSessionState();
  if (isProblemTimer(state)) return changeProblemTimer((timer) => pauseAt(timer, at));
  return state?.runningSince && state.runningSince < at ? pauseSession(at) : state;
}

/** Continues the timer that the break paused. A timer that the user paused before it stays. */
export function resumeTimerAfter(at: number) {
  const state = getSessionState();
  if (isProblemTimer(state)) return changeProblemTimer((timer) => resumeAt(timer, at, Date.now()));
  return state?.pausedAt === at ? resumeSession() : state;
}

export function pauseSession(now = Date.now()) {
  const state = getSessionState();
  if (!state || isProblemTimer(state) || !state.runningSince) return state;
  return write({
    ...state,
    accumulatedMs: sessionElapsedMs(state, now),
    runningSince: null,
    pausedAt: now,
    lastRunMs: Math.max(0, now - state.runningSince),
  });
}

export function resumeSession() {
  const state = getSessionState();
  if (!state || isProblemTimer(state) || state.runningSince) return state;
  return write({ ...state, runningSince: Date.now(), pausedAt: undefined });
}

export const stopSession = () => write(null);

/** Calls the listener when this or another window changes the session. */
export function onSessionChange(listener: () => void) {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    // The key is null when the whole storage was cleared.
    if (event.key === KEY || event.key === null) listener();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

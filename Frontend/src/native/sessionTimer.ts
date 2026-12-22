import { registerPlugin } from '@capacitor/core';
import type { ProblemTimer } from '../stem/problemTimer';
import type { IMediaDocument } from '../types';
import { isNativeApp } from '../utils/nativeRuntime';

/** The media fields that the session keeps to prefill the log. */
export type SessionMedia = Pick<
  IMediaDocument,
  | 'contentId'
  | 'type'
  | 'title'
  | 'contentImage'
  | 'coverImage'
  | 'isAdult'
  | 'isAdultImage'
  | 'episodes'
  | 'episodeDuration'
  | 'runtime'
  | 'volumes'
>;

/** An immersion session. Keep the fields aligned with Mobile/android/.../timer/SessionTimerState.java. */
export interface ImmersionSession {
  /** Sessions of an older version have no kind. */
  kind?: 'immersion';
  userId: string;
  /** The title that the notification shows. */
  title: string;
  media: SessionMedia;
  /** Time counted before the current run, in milliseconds. */
  accumulatedMs: number;
  /** Start of the current run (epoch milliseconds), or null while paused. */
  runningSince: number | null;
  startedAt: number;
}

/** The one session of this device. The notification of the phone shows it. */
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
}

interface StateResult {
  state?: string | null;
}

interface NihongoSessionTimerPlugin {
  start(options: { data: string }): Promise<StateResult>;
  pause(): Promise<StateResult>;
  resume(): Promise<StateResult>;
  stop(): Promise<StateResult>;
  getState(): Promise<StateResult>;
  /** Writes only when the stored text is still `before`, because the notification changes it too. */
  replace(options: { before: string; data: string }): Promise<StateResult & { replaced: boolean }>;
  refresh(): Promise<StateResult>;
  checkPermissions(): Promise<{ notifications: string }>;
  requestPermissions(): Promise<{ notifications: string }>;
  addListener(
    event: 'stateChange',
    listener: () => void
  ): Promise<{ remove: () => Promise<void> }>;
}

const NihongoSessionTimer =
  registerPlugin<NihongoSessionTimerPlugin>('NihongoSessionTimer');

const LOCAL_KEY = 'nihongo:session-timer';
const localListeners = new Set<() => void>();

/** Older native builds do not have the plugin. They keep the timer in the web view only. */
let nativeMissing = false;
const nativeAvailable = () => isNativeApp() && !nativeMissing;

function isUnimplemented(error: unknown) {
  return (
    typeof error === 'object' &&
    error !== null &&
    (error as { code?: string }).code === 'UNIMPLEMENTED'
  );
}

function parseState(raw: string | null | undefined): SessionTimerState | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as SessionTimerState;
    const isValid = isProblemTimer(value) ? Array.isArray(value.events) : Boolean(value?.media?.contentId);
    return isValid ? value : null;
  } catch {
    return null;
  }
}

function readLocal() {
  try {
    return parseState(localStorage.getItem(LOCAL_KEY));
  } catch {
    return null;
  }
}

function writeLocal(state: SessionTimerState | null) {
  try {
    if (state) localStorage.setItem(LOCAL_KEY, JSON.stringify(state));
    else localStorage.removeItem(LOCAL_KEY);
  } catch {
    /* Storage can be unavailable. The timer then lasts until reload. */
  }
  localListeners.forEach((listener) => listener());
  return state;
}

async function callNative(
  run: () => Promise<StateResult>,
  fallback: () => SessionTimerState | null
) {
  if (!nativeAvailable()) return fallback();
  try {
    return parseState((await run()).state);
  } catch (error) {
    if (!isUnimplemented(error)) throw error;
    nativeMissing = true;
    return fallback();
  }
}

export function sessionElapsedMs(state: ImmersionSession, now = Date.now()) {
  const accumulated = Math.max(0, state.accumulatedMs || 0);
  if (!state.runningSince) return accumulated;
  return accumulated + Math.max(0, now - state.runningSince);
}

export function getSessionState() {
  return callNative(() => NihongoSessionTimer.getState(), readLocal);
}

export function startSession(input: SessionStartInput) {
  const now = Date.now();
  return begin({ ...input, accumulatedMs: 0, runningSince: now, startedAt: now });
}

export function startProblemTimer(input: Omit<ProblemTimer, 'kind' | 'startedAt' | 'events'>) {
  return begin({ ...input, kind: 'stem', startedAt: Date.now(), events: [] });
}

function begin(data: SessionTimerState) {
  return callNative(
    () => NihongoSessionTimer.start({ data: JSON.stringify(data) }),
    () => writeLocal(data)
  );
}

/** Changes the problem timer from its newest state, also when the notification changed it a moment ago. */
export function changeProblemTimer(update: (timer: ProblemTimer) => ProblemTimer) {
  return callNative(
    async () => {
      // Each new try means that a press on the notification came between.
      for (let tries = 0; tries < 10; tries++) {
        const current = await NihongoSessionTimer.getState();
        const timer = parseState(current.state);
        if (!isProblemTimer(timer)) return current;
        const next = update(timer);
        if (next === timer) return current;
        const answer = await NihongoSessionTimer.replace({ before: current.state!, data: JSON.stringify(next) });
        if (answer.replaced) return answer;
      }
      return NihongoSessionTimer.getState();
    },
    () => {
      const timer = readLocal();
      if (!isProblemTimer(timer)) return timer;
      const next = update(timer);
      return next === timer ? timer : writeLocal(next);
    }
  );
}

export function pauseSession() {
  return callNative(
    () => NihongoSessionTimer.pause(),
    () => {
      const state = readLocal();
      if (!state || isProblemTimer(state) || !state.runningSince) return state;
      return writeLocal({
        ...state,
        accumulatedMs: sessionElapsedMs(state),
        runningSince: null,
      });
    }
  );
}

export function resumeSession() {
  return callNative(
    () => NihongoSessionTimer.resume(),
    () => {
      const state = readLocal();
      if (!state || isProblemTimer(state) || state.runningSince) return state;
      return writeLocal({ ...state, runningSince: Date.now() });
    }
  );
}

export function stopSession() {
  return callNative(
    () => NihongoSessionTimer.stop(),
    () => writeLocal(null)
  );
}

/** Show the notification again. */
export function refreshSession() {
  return callNative(() => NihongoSessionTimer.refresh(), readLocal);
}

/** Return false when the user does not allow notifications. The timer still works in the app. */
export async function ensureSessionNotifications() {
  if (!nativeAvailable()) return true;
  try {
    let { notifications } = await NihongoSessionTimer.checkPermissions();
    if (notifications === 'prompt' || notifications === 'prompt-with-rationale') {
      ({ notifications } = await NihongoSessionTimer.requestPermissions());
    }
    return notifications === 'granted';
  } catch {
    return true;
  }
}

/** Call the listener when the notification or another window changes the session. */
export function onSessionChange(listener: () => void) {
  localListeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    // The key is null when the whole storage was cleared.
    if (event.key === LOCAL_KEY || event.key === null) listener();
  };
  window.addEventListener('storage', onStorage);
  let removeNative: (() => Promise<void>) | undefined;
  let disposed = false;
  if (nativeAvailable()) {
    NihongoSessionTimer.addListener('stateChange', listener)
      .then((handle) => {
        if (disposed) void handle.remove();
        else removeNative = handle.remove;
      })
      .catch(() => {
        /* Older native builds do not have the plugin. */
      });
  }
  return () => {
    disposed = true;
    localListeners.delete(listener);
    window.removeEventListener('storage', onStorage);
    void removeNative?.();
  };
}

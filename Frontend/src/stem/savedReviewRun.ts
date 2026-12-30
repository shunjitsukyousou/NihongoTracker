import { useUserDataStore } from '../store/userData';
import type { ReviewRunState } from './reviewSession';

/** The reviews that are due, or a practice. Each kind keeps its own run. */
export type RunKind = 'reviews' | 'practice';

const KEYS: Record<RunKind, string> = { reviews: 'stemReviewRun', practice: 'stemPracticeRun' };

/** Each window has a session of its own. */
interface Saved extends ReviewRunState {
  userId: string;
  /** Another day has other reviews. */
  day: string;
}

const ownerId = () => useUserDataStore.getState().user?._id ?? '';

export function readReviewRun(kind: RunKind, day: string): ReviewRunState | null {
  try {
    const saved = JSON.parse(sessionStorage.getItem(KEYS[kind]) ?? 'null') as Saved | null;
    return saved && saved.userId === ownerId() && saved.day === day ? saved : null;
  } catch {
    return null;
  }
}

export function saveReviewRun(kind: RunKind, day: string, run: ReviewRunState) {
  try {
    sessionStorage.setItem(KEYS[kind], JSON.stringify({ ...run, userId: ownerId(), day } satisfies Saved));
  } catch {
    // Without storage, a reload ends the session.
  }
}

export function forgetReviewRun(kind: RunKind) {
  try {
    sessionStorage.removeItem(KEYS[kind]);
  } catch {
    // Without storage, there is no saved session.
  }
}

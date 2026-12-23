import { useUserDataStore } from '../store/userData';
import type { ReviewRunState } from './reviewSession';

const KEY = 'stemReviewRun';

/** Each window has a session of its own. */
interface Saved extends ReviewRunState {
  userId: string;
  /** Another day has other reviews. */
  day: string;
}

const ownerId = () => useUserDataStore.getState().user?._id ?? '';

export function readReviewRun(day: string): ReviewRunState | null {
  try {
    const saved = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as Saved | null;
    return saved && saved.userId === ownerId() && saved.day === day ? saved : null;
  } catch {
    return null;
  }
}

export function saveReviewRun(day: string, run: ReviewRunState) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ ...run, userId: ownerId(), day } satisfies Saved));
  } catch {
    // Without storage, a reload ends the session.
  }
}

export function forgetReviewRun() {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // Without storage, there is no saved session.
  }
}

import { useUserDataStore } from '../store/userData';
import { isNativeApp } from '../utils/nativeRuntime';
import type { ReviewRunState } from './reviewSession';

const KEY = 'stemReviewRun';

/** The phone can stop the app at any time. In a browser, each window has a session of its own. */
const storage = () => (isNativeApp() ? localStorage : sessionStorage);

interface Saved extends ReviewRunState {
  userId: string;
  /** Another day has other reviews. */
  day: string;
}

const ownerId = () => useUserDataStore.getState().user?._id ?? '';

export function readReviewRun(day: string): ReviewRunState | null {
  try {
    const saved = JSON.parse(storage().getItem(KEY) ?? 'null') as Saved | null;
    return saved && saved.userId === ownerId() && saved.day === day ? saved : null;
  } catch {
    return null;
  }
}

export function saveReviewRun(day: string, run: ReviewRunState) {
  try {
    storage().setItem(KEY, JSON.stringify({ ...run, userId: ownerId(), day } satisfies Saved));
  } catch {
    // Without storage, a reload ends the session.
  }
}

export function forgetReviewRun() {
  try {
    storage().removeItem(KEY);
  } catch {
    // Without storage, there is no saved session.
  }
}

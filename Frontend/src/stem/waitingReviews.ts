import {
  changeOfflineOperation,
  getOfflineOperations,
  type OfflineOperation,
} from '../offline/offlineStore';
import { useUserDataStore } from '../store/userData';
import { isNativeApp } from '../utils/nativeRuntime';
import { withWaitingChanges } from './waitingExercises';
import type { NewAttempt, StemExercise, StemReviews } from './types';

/** An answer on the review screen that waits on the phone for the computer. */
export interface WaitingReview {
  exerciseId: string;
  attempt: NewAttempt;
  /** Names the exercise in the list of pending changes. */
  name: string;
  /** The user took the answer back, but the computer can have it already. So the phone sends both. */
  isUndone?: boolean;
}

async function waitingOperations(): Promise<OfflineOperation[]> {
  const userId = useUserDataStore.getState().user?._id;
  if (!isNativeApp() || !userId) return [];
  return (await getOfflineOperations(userId)).filter((operation) => operation.type === 'stemAttempt');
}

const answeredIds = async () =>
  new Set((await waitingOperations()).filter(({ payload }) => !payload.isUndone).map(({ payload }) => payload.exerciseId));

/** The next XP of an exercise is not known while an answer waits. Zero means that. */
export async function withoutNextXp(exercises: StemExercise[]): Promise<StemExercise[]> {
  const answered = await answeredIds();
  if (!answered.size) return exercises;
  return exercises.map((exercise) => (answered.has(exercise._id) ? { ...exercise, nextXp: 0 } : exercise));
}

/** Leaves out the exercises that the user answered or retired on the phone, and shows waiting notes. */
export async function withoutWaiting(reviews: StemReviews): Promise<StemReviews> {
  const done = await answeredIds();
  const exercises = await withWaitingChanges(reviews.exercises);
  return { ...reviews, exercises: exercises.filter((exercise) => !done.has(exercise._id) && !exercise.retired) };
}

/** Takes a waiting answer back. False means that it does not wait any more. */
export async function discardWaiting(id: string): Promise<boolean> {
  const operation = (await waitingOperations()).find((other) => other.id === id);
  if (!operation) return false;
  let wasWaiting = false;
  await changeOfflineOperation(operation, (current) => {
    wasWaiting = Boolean(current);
    return current?.attempted ? { ...current, payload: { ...current.payload, isUndone: true } } : undefined;
  });
  return wasWaiting;
}

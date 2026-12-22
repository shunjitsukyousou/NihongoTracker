import { changeOfflineOperation, getOfflineOperations } from '../offline/offlineStore';
import { useUserDataStore } from '../store/userData';
import { isNativeApp } from '../utils/nativeRuntime';
import type { ExerciseChange, StemExercise } from './types';

/** A change of an exercise that waits on the phone for the computer. */
export interface WaitingExercise {
  exerciseId: string;
  change: Pick<ExerciseChange, 'note' | 'retired'>;
  /** Names the exercise in the list of pending changes. */
  name: string;
}

async function waitingOperations() {
  const userId = useUserDataStore.getState().user?._id;
  if (!isNativeApp() || !userId) return [];
  return (await getOfflineOperations(userId)).filter((operation) => operation.type === 'stemExercise');
}

/** The exercises with the changes in their order, so a later change wins. */
export function applyChanges<T extends Pick<StemExercise, '_id'>>(exercises: T[], changes: WaitingExercise[]): T[] {
  return exercises.map((exercise) =>
    changes
      .filter(({ exerciseId }) => exerciseId === exercise._id)
      .reduce((current, { change }) => ({ ...current, ...change }), exercise),
  );
}

/** Shows the changes that wait in an answer of the computer. */
export async function withWaitingChanges<T extends Pick<StemExercise, '_id'>>(exercises: T[]): Promise<T[]> {
  const changes = (await waitingOperations()).map(({ payload }) => payload as unknown as WaitingExercise);
  return changes.length ? applyChanges(exercises, changes) : exercises;
}

/**
 * Removes a change that the computer rejected at once. The screen shows the error, and a rejected
 * change in the outbox would block the next try.
 */
export async function discardRejected(id: string) {
  const userId = useUserDataStore.getState().user?._id;
  if (!userId) return;
  await changeOfflineOperation({ id, userId }, (current) => (current?.status === 'failed' ? undefined : current));
}

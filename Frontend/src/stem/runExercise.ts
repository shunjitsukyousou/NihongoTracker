import type { PracticeExercise, StemExercise } from './types';

/** An exercise that a practice offers can have no try yet. Then it has no page and no reviews. */
export function isTried(exercise: PracticeExercise): exercise is StemExercise {
  return 'lastResult' in exercise;
}

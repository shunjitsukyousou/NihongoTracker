import type { PracticeExercise, StemExercise } from './types';

/** A formula card has an answer. The review shows it after a press. */
export const isCard = (exercise: PracticeExercise) => Boolean(exercise.answer);

/** An exercise that a practice offers can have no try yet. Then it has no page and no reviews. */
export function isTried(exercise: PracticeExercise): exercise is StemExercise {
  return 'lastResult' in exercise;
}

import type { StemExercise } from './types';

/** Wrong exercises first, then unsure ones, each with the newest try first. */
export function sortByNeed(exercises: StemExercise[]) {
  const need = (exercise: StemExercise) => (exercise.lastResult === 'wrong' ? 0 : exercise.unsure ? 1 : 2);
  return [...exercises].sort((a, b) => need(a) - need(b) || b.lastDate.localeCompare(a.lastDate));
}

export interface MistakeGroup {
  topic: string;
  exercises: StemExercise[];
  /** The exercises whose last try is wrong. */
  open: number;
}

/**
 * The mistakes of each skill, the skill with the most open ones first. An exercise with two skills is
 * in both groups. With `isShown`, only some topics get a group.
 */
export function mistakeGroups(exercises: StemExercise[], isShown: (topic: string) => boolean = () => true): MistakeGroup[] {
  const groups = new Map<string, StemExercise[]>();
  for (const exercise of exercises)
    for (const topic of exercise.topics.filter(isShown)) groups.set(topic, [...(groups.get(topic) ?? []), exercise]);
  const found = [...groups].map(([topic, own]) => ({
    topic,
    exercises: sortByNeed(own),
    open: own.filter((exercise) => exercise.lastResult === 'wrong').length,
  }));
  return found.sort((a, b) => b.open - a.open || b.exercises.length - a.exercises.length || (a.topic < b.topic ? -1 : 1));
}

import { parseDateValue } from '../utils/dateInput';
import type { AttemptResult, StemExercise } from './types';

const DAY_MS = 86_400_000;

/** The exercises of one resource that are due. */
export interface ReviewGroup {
  /** Null for the exercises without a resource. */
  resourceId: string | null;
  title: string;
  exercises: StemExercise[];
  /** The days since the oldest one was due. */
  late: number;
}

const daysBetween = (from: string, to: string) =>
  Math.round((parseDateValue(to)!.getTime() - parseDateValue(from)!.getTime()) / DAY_MS);

/** The due exercises by resource, in the order of the server: the most overdue resource first. */
export function reviewGroups(exercises: StemExercise[], today: string): ReviewGroup[] {
  const groups = new Map<string | null, ReviewGroup>();
  for (const exercise of exercises) {
    if (!exercise.dueOn || exercise.dueOn > today) continue;
    const { resourceId } = exercise.where;
    const group = groups.get(resourceId) ?? {
      resourceId, title: exercise.resourceTitle ?? 'Without a resource', exercises: [], late: 0,
    };
    group.exercises.push(exercise);
    group.late = Math.max(group.late, daysBetween(exercise.dueOn, today));
    groups.set(resourceId, group);
  }
  return [...groups.values()];
}

export interface Answer {
  exercise: StemExercise;
  result: AttemptResult;
  seconds: number;
  /** The new try. A try that waits on the phone has an ID that starts with `offline-`. */
  attemptId: string;
  date: string;
}

/** The exercises that are left, the first one on the screen, and the answers, oldest first. */
export interface ReviewSession {
  queue: StemExercise[];
  answers: Answer[];
}

export const startSession = (exercises: StemExercise[]): ReviewSession => ({ queue: exercises, answers: [] });

export const answered = ({ queue, answers }: ReviewSession, answer: Answer): ReviewSession => ({
  queue: queue.filter((exercise) => exercise._id !== answer.exercise._id),
  answers: [...answers, answer],
});

/** Takes the last answer back, and shows its exercise again. */
export const undone = ({ queue, answers }: ReviewSession): ReviewSession =>
  answers.length
    ? { queue: [answers[answers.length - 1].exercise, ...queue], answers: answers.slice(0, -1) }
    : { queue, answers };

/** Moves the exercise to the end. */
export const skipped = ({ queue: [first, ...rest], answers }: ReviewSession): ReviewSession => ({
  queue: first ? [...rest, first] : rest,
  answers,
});

export const removed = ({ queue, answers }: ReviewSession, id: string): ReviewSession => ({
  queue: queue.filter((exercise) => exercise._id !== id),
  answers,
});

export const changed = ({ queue, answers }: ReviewSession, id: string, change: Partial<StemExercise>): ReviewSession => ({
  queue: queue.map((exercise) => (exercise._id === id ? { ...exercise, ...change } : exercise)),
  answers,
});

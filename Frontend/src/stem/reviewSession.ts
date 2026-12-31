import { parseDateValue } from '../utils/dateInput';
import { startWatch, type Stopwatch } from './stopwatch';
import { isCard, isTried } from './runExercise';
import type { AttemptResult, PracticeExercise, StemExercise, StemReviews, WrongCause } from './types';

const DAY_MS = 86_400_000;

/** The exercises of one resource that are due, or the formula cards. */
export interface ReviewGroup {
  key: string;
  /** Null for the exercises without a resource. */
  resourceId: string | null;
  title: string;
  exercises: PracticeExercise[];
  /** The days since the oldest one was due. */
  late: number;
}

const daysBetween = (from: string, to: string) =>
  Math.round((parseDateValue(to)!.getTime() - parseDateValue(from)!.getTime()) / DAY_MS);

/**
 * The due exercises by resource, in the order of the server: the most overdue resource first. The cards
 * come last, with the new ones after the others.
 */
export function reviewGroups({ exercises, newCards }: Pick<StemReviews, 'exercises' | 'newCards'>, today: string): ReviewGroup[] {
  const groups = new Map<string, ReviewGroup>();
  const cards: ReviewGroup = { key: 'cards', resourceId: null, title: 'Formula cards', exercises: [], late: 0 };
  for (const exercise of exercises) {
    if (!exercise.dueOn || exercise.dueOn > today) continue;
    const { resourceId } = exercise.where;
    const key = resourceId ?? 'none';
    const group = isCard(exercise)
      ? cards
      : (groups.get(key) ?? { key, resourceId, title: exercise.resourceTitle ?? 'Without a resource', exercises: [], late: 0 });
    group.exercises.push(exercise);
    group.late = Math.max(group.late, daysBetween(exercise.dueOn, today));
    if (group !== cards) groups.set(key, group);
  }
  cards.exercises.push(...newCards);
  return [...groups.values(), ...(cards.exercises.length ? [cards] : [])];
}

export interface Answer {
  exercise: PracticeExercise;
  result: AttemptResult;
  seconds: number;
  /** The new try. */
  attemptId: string;
  xp: number;
  /** Why it went wrong. The user can say it after the answer. */
  cause?: WrongCause | null;
  date: string;
}

/** The exercises that are left, the first one on the screen, and the answers, oldest first. */
export interface ReviewSession {
  queue: PracticeExercise[];
  answers: Answer[];
}

export const startSession = (exercises: PracticeExercise[]): ReviewSession => ({ queue: exercises, answers: [] });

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
  queue: queue.map((exercise) => (isTried(exercise) && exercise._id === id ? { ...exercise, ...change } : exercise)),
  answers,
});

export const explained = ({ queue, answers }: ReviewSession, attemptId: string, cause: WrongCause | null): ReviewSession => ({
  queue,
  answers: answers.map((answer) => (answer.attemptId === attemptId ? { ...answer, cause } : answer)),
});

/** The topics of the exercises that went wrong because of a concept. */
export const conceptTopics = (answers: Answer[]) => [
  ...new Set(answers.filter((answer) => answer.cause === 'concept').flatMap((answer) => answer.exercise.topics)),
];

export const sessionXp = (answers: Answer[]) => answers.reduce((sum, answer) => sum + answer.xp, 0);

/** A session with the time of the exercise on the screen. */
export interface ReviewRunState {
  session: ReviewSession;
  watch: Stopwatch;
}

export const startRun = (exercises: PracticeExercise[], now: number): ReviewRunState => ({
  session: startSession(exercises),
  watch: startWatch(now),
});

/**
 * The saved session after a reload. It leaves out the exercises that are not due any more, such as
 * the ones that the user answered on another computer. Null means that nothing is left of it.
 */
export function restoredRun({ session, watch }: ReviewRunState, due: PracticeExercise[], now: number): ReviewRunState | null {
  const byId = new Map(due.map((exercise) => [exercise._id, exercise]));
  const queue = session.queue.flatMap(({ _id: id }) => byId.get(id) ?? []);
  if (!queue.length) return null;
  const isSame = queue[0]?._id === session.queue[0]?._id;
  return { session: { ...session, queue }, watch: isSame ? watch : startWatch(now) };
}

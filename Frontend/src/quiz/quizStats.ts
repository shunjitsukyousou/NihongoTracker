import type { ConquestState, QuizDay, QuizTotals } from '../api/quizApi';
import { chartBuckets } from '../utils/period';
import type { DeckIndex } from './deckTree';

export type QuizMetric = 'answers' | 'right' | 'time' | 'quizzes';

/** The part of right answers in percent, or null without an answer. */
export const rightPercent = ({ answers, right }: Pick<QuizTotals, 'answers' | 'right'>) =>
  answers ? Math.round((right / answers) * 100) : null;

const NONE = { quizzes: 0, answers: 0, right: 0, firstTry: 0, seconds: 0 };

type Sums = typeof NONE;

export const sumDays = (days: QuizDay[]): Sums =>
  days.reduce(
    (sum, day) => ({
      quizzes: sum.quizzes + day.quizzes,
      answers: sum.answers + day.answers,
      right: sum.right + day.right,
      firstTry: sum.firstTry + day.firstTry,
      seconds: sum.seconds + day.seconds,
    }),
    NONE,
  );

/** The parts of a chart, with the sums of their days. */
export function quizBuckets(days: QuizDay[], from: string, to: string): { label: string; sums: Sums }[] {
  const { buckets, keyOf } = chartBuckets(from, to);
  const inBucket = new Map<string, QuizDay[]>();
  for (const day of days) inBucket.set(keyOf(day.day), [...(inBucket.get(keyOf(day.day)) ?? []), day]);
  return buckets.map(({ key, label }) => ({ label, sums: sumDays(inBucket.get(key) ?? []) }));
}

/** The words that start these quizzes in a command, or none when one of them is gone. */
export function namesOf({ byId }: DeckIndex, ids: string[]): string[] {
  const names = ids.flatMap((id) => byId.get(id)?.deck.name ?? []);
  return names.length === ids.length ? names : [];
}

/** The cards of a conquest, where a quiz of the app counts as one. Null when a quiz is gone or has no cards. */
export function conquestNumbers({ decks, generators, total, conquered }: ConquestState, index: DeckIndex) {
  const inIt = new Set(decks.flatMap((id) => index.byId.get(id)?.generators ?? []));
  const all = total + inIt.size;
  if (!all || !namesOf(index, decks).length) return null;
  return { total: all, conquered: conquered + generators.filter((id) => inIt.has(id)).length };
}

import type { QuizDay, QuizTotals } from '../api/quizApi';
import { chartBuckets } from '../utils/period';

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

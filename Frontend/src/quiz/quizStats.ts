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

/**
 * The cards of a conquest, where a quiz that makes its problems counts as one, and each question of the
 * other quizzes of the app too. Null when a quiz is gone or has no cards.
 */
export function conquestNumbers({ decks, generators, total, conquered }: ConquestState, index: DeckIndex) {
  const nodes = decks.flatMap((id) => index.byId.get(id) ?? []);
  const inIt = new Set(nodes.flatMap((node) => node.generators));
  const banks = new Set(nodes.flatMap((node) => node.banks));
  const all = [...banks].reduce((sum, id) => sum + index.byId.get(id)!.deck.cards, total + inIt.size);
  if (!all || !namesOf(index, decks).length) return null;
  // The key of a question has the ID of its quiz before a colon.
  const isIn = (key: string) => inIt.has(key) || (key.includes(':') && banks.has(key.split(':')[0]));
  return { total: all, conquered: conquered + generators.filter(isIn).length };
}

import type { RightTimes } from '../api/quizApi';

/** Fewer right answers say little, because one of them can be slow by chance. */
const MIN_ANSWERS = 3;
/** The part of its time that a slow quiz takes. An exam needs some of it to read and to check. */
const SLOW_PART = 2 / 3;

export interface SlowQuiz {
  deckId: string;
  /** The usual time of a right answer. */
  seconds: number;
  /** The time that the quiz gives for a question. */
  limit: number;
}

/** The middle value, so one long pause does not count. */
function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

/** The quizzes with right answers that need most of their time, the slowest first. */
export function slowQuizzes(times: RightTimes[], limitOf: (deckId: string) => number | undefined): SlowQuiz[] {
  return times
    .flatMap(({ deckId, seconds }) => {
      const limit = limitOf(deckId);
      if (!limit || seconds.length < MIN_ANSWERS) return [];
      const usual = median(seconds);
      return usual >= limit * SLOW_PART ? [{ deckId, seconds: usual, limit }] : [];
    })
    .sort((a, b) => b.seconds / b.limit - a.seconds / a.limit);
}

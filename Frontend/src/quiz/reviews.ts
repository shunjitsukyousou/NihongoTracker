import type { QuizReview } from '../api/quizApi';
import { dayText } from '../utils/period';
import type { DeckNode } from './deckTree';

/** The quizzes to review on this day, the ones that wait the longest first. */
export const dueQuizzes = (reviews: QuizReview[], today: string) => reviews.filter(({ dueOn }) => dueOn !== null && dueOn <= today);

/** What the list says about a quiz of the app: its step, or the learned ones of a group. Empty before the first answer. */
export function reviewText({ deck, generators, banks }: DeckNode, reviews: ReadonlyMap<string, QuizReview>, today: string): string {
  const quizzes = [...generators, ...banks];
  if (quizzes.length !== 1 || quizzes[0] !== deck._id) {
    const learned = quizzes.filter((id) => reviews.get(id)?.step === 'learned').length;
    return learned ? `${learned} learned` : '';
  }
  const review = reviews.get(deck._id);
  if (!review) return '';
  const { step, questions, dueOn } = review;
  if (step === 'practice' && !dueOn) return `${questions} more right in a row to finish the practice`;
  const isDue = dueOn !== null && dueOn <= today;
  if (step === 'learned') return isDue ? 'learned, to review' : `learned, comes back ${dayText(dueOn!)}`;
  if (step === 'check') return isDue ? 'to check in a review' : `check from ${dayText(dueOn!)}`;
  return 'missed, to review';
}

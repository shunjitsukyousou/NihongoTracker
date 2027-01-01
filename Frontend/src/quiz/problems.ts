import type { QuizProblem } from '../api/quizApi';
import type { DeckIndex } from './deckTree';

/** The wrong questions as a text, for the person who corrects the quizzes of the app. */
export function problemsText(problems: QuizProblem[], { byId }: DeckIndex): string {
  const textOf = ({ endedAt, answer }: QuizProblem) => {
    const deck = byId.get(answer.deckId)?.deck;
    const lines = [
      ['Quiz', deck ? `${deck.name} (${deck.title})` : answer.deckId],
      ['Question', answer.question],
      ['Answer', answer.answer],
      ['Typed', answer.typed],
      ['Note', answer.note],
      ['Variant', answer.variant],
      ['Problem', answer.problem],
      ['Date', endedAt.slice(0, 10)],
    ];
    return lines.flatMap(([label, value]) => (value ? [`${label}: ${value}`] : [])).join('\n');
  };
  return problems.map(textOf).join('\n\n');
}

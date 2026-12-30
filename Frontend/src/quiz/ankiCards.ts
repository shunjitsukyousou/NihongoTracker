import type { AddedToAnki, AnkiTable, FullQuizDeck, QuizAnswer, QuizCard } from '../api/quizApi';
import { splitMath } from '../utils/mathText';
import { plural } from '../utils/plural';
import { withMarks } from './cardFiles';
import { withLetter } from './answers';
import { withoutBold } from './cardText';
import type { CardTable } from './cards';

/** A card with the quiz that has its files. */
export type AnkiCard = QuizCard & { deckId: string };

/** The cards that Anki can have. A generated problem never comes back with the same numbers, so it is no card. */
export const forAnki = <Card extends { generated?: boolean }>(cards: Card[]) => cards.filter(({ generated }) => !generated);

const PARTS = { text: ['', ''], inline: ['\\(', '\\)'], block: ['\\[', '\\]'] } as const;

/** What tells the cards of a deck apart. */
const keyOf = ({ question, variant }: Pick<QuizCard, 'question' | 'variant'>) => JSON.stringify([question, variant]);

/** Writes the formulas with the marks that Anki knows. */
const ankiMath = (text: string) =>
  splitMath(withoutBold(text)).map(({ kind, text: part }) => `${PARTS[kind][0]}${part}${PARTS[kind][1]}`).join('');

/** A note of Anki has no place for the shared text and the choices, so they go to the question. */
export const toAnki = ({ deckId, question, answers, note, options, passage }: AnkiCard): AnkiCard => ({
  deckId,
  question: ankiMath([passage, question, ...(options ?? []).map((option) => withLetter(option, options))].filter(Boolean).join('\n')),
  answers: answers.map((answer) => ankiMath(withLetter(answer, options))),
  note: ankiMath(note),
});

/**
 * The cards of some answers, each one once. A report has only the first answer of a card, so the quiz
 * gives the others. A card that its quiz no longer has comes from the report.
 */
export async function cardsOfAnswers(
  answers: QuizAnswer[],
  getDeck: (id: string) => Promise<Pick<FullQuizDeck, 'cards' | 'passages'>>,
): Promise<AnkiCard[]> {
  const cards = new Map<string, AnkiCard>();
  for (const deckId of new Set(answers.map((answer) => answer.deckId))) {
    // The quiz can be gone.
    const deck = await getDeck(deckId).catch(() => null);
    const saved = new Map(deck?.cards.map((card) => [keyOf(card), card]));
    for (const { question, variant, answer, note } of answers.filter((other) => other.deckId === deckId)) {
      const key = keyOf({ question, variant });
      const card: QuizCard = saved.get(key) ?? { question, answers: [answer], note };
      const passage = card.passage && deck?.passages?.[card.passage];
      cards.set(`${deckId} ${key}`, {
        deckId, question, answers: card.answers, note: card.note,
        ...(card.options && { options: card.options }),
        ...(passage && { passage }),
      });
    }
  }
  return [...cards.values()];
}

const cardWord = (count: number) => plural(count, 'card', 'cards');

/** What happened to the cards, in one line. */
export function addedText({ added, known, failed, missingFiles, error }: AddedToAnki): string {
  return [
    added || !(known || failed) ? `${added} ${cardWord(added)} added to Anki.` : '',
    known ? `Anki has ${known} ${cardWord(known)} already.` : '',
    failed ? `${failed} ${cardWord(failed)} not added${error ? `: ${error}` : ''}.` : '',
    missingFiles ? `${missingFiles} ${plural(missingFiles, 'file is', 'files are')} not on this computer, so Anki does not have ${plural(missingFiles, 'it', 'them')}.` : '',
  ].filter(Boolean).join(' ');
}

const LINE_TAG = /<\/?(?:br|div|p|li|ul|ol|tr|h[1-6])\b[^>]*>/gi;
const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

function letterOf(entity: string, name: string) {
  if (!name.startsWith('#')) return ENTITIES[name.toLowerCase()] ?? entity;
  const code = /^#x/i.test(name) ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10);
  return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : entity;
}

/** The text of a field of Anki, without its HTML. The images stay as marks. */
export function plainField(html: string): string {
  return withMarks(html)
    .replace(/<(style|script)\b[\s\S]*?<\/\1>/gi, '')
    .replace(LINE_TAG, '\n')
    .replace(/<[a-z/!][^>]*>/gi, '')
    .replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, letterOf)
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .join('\n');
}

/** The notes of one type as the rows of a file. The first row has the names of the fields. */
export function tableOfNotes({ fields, rows }: Pick<AnkiTable, 'fields' | 'rows'>): CardTable {
  const row = (cells: string[], index: number) => ({ line: index + 1, cells, quoted: cells.map(() => false) });
  return { rows: [fields, ...rows.map((cells) => cells.map(plainField))].map(row), width: Math.max(2, fields.length) };
}

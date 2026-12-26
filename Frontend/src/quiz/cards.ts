import type { QuizCard } from '../api/quizApi';

export interface ReadCards {
  cards: QuizCard[];
  /** The number of the first line that is no card, from 1. */
  badLine?: number;
  /** The title and the instructions of a file that has them. */
  title?: string;
  instructions?: string;
}

const clean = (texts: string[]) => [...new Set(texts.map((text) => text.trim()).filter(Boolean))];

/** Joins the cards with the same question, because a deck has each question once. */
function joined(cards: QuizCard[]): QuizCard[] {
  const found = new Map<string, QuizCard>();
  for (const card of cards) {
    const old = found.get(card.question);
    if (!old) found.set(card.question, card);
    else
      found.set(card.question, {
        ...old,
        answers: clean([...old.answers, ...card.answers]),
        note: clean([old.note, card.note]).join('; '),
      });
  }
  return [...found.values()];
}

/** Splits a text into rows and cells. A cell in quotes can have separators and line breaks. */
function readRows(text: string, separator: string) {
  const rows: { line: number; cells: string[]; quoted: boolean[] }[] = [];
  let line = 1;
  let row = { line, cells: [''], quoted: [false] };
  let isQuoted = false;
  for (let at = 0; at < text.length; at += 1) {
    const letter = text[at];
    const last = row.cells.length - 1;
    if (letter === '\n') line += 1;
    if (isQuoted) {
      if (letter !== '"') row.cells[last] += letter;
      else if (text[at + 1] === '"') {
        row.cells[last] += '"';
        at += 1;
      } else isQuoted = false;
    } else if (letter === '"' && !row.cells[last].trim()) {
      isQuoted = true;
      row.cells[last] = '';
      row.quoted[last] = true;
    } else if (letter === separator) {
      row.cells.push('');
      row.quoted.push(false);
    } else if (letter === '\n') {
      rows.push(row);
      row = { line, cells: [''], quoted: [false] };
    } else row.cells[last] += letter;
  }
  rows.push(row);
  return rows.filter(({ cells }) => cells.some((cell) => cell.trim()));
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;
const textOf = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

/** Reads a deck of Kotoba. Its own decks and the ones of its users have different names for the fields. */
function readJson(text: string): ReadCards | null {
  let file: unknown;
  try {
    file = JSON.parse(text);
  } catch {
    return null;
  }
  const rows = Array.isArray(file) ? file : isRecord(file) && Array.isArray(file.cards) ? file.cards : null;
  if (!rows) return null;
  const cards = rows.filter(isRecord).flatMap((row) => {
    const given = row.answers ?? row.answer;
    const answers = clean((Array.isArray(given) ? given : [given]).map(textOf));
    const question = textOf(row.question);
    const note = textOf(row.note) || textOf(row.meaning) || textOf(row.comment);
    return question && answers.length ? [{ question, answers, note }] : [];
  });
  const deck = isRecord(file) ? file : {};
  return { cards: joined(cards), title: textOf(deck.name), instructions: textOf(deck.instructions) };
}

/**
 * Reads cards from a typed text, a CSV or TSV file, or a JSON deck of Kotoba. A row has the question,
 * the answers, and an optional note. Semicolons are between the answers. A cell in quotes can have
 * commas between them, as in the CSV files of Kotoba.
 */
export function readCards(input: string): ReadCards {
  const text = input.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  if (/^\s*[[{]/.test(text)) {
    const deck = readJson(text);
    if (deck) return deck;
  }
  const rows = readRows(text, text.includes('\t') ? '\t' : ',');
  if (/^questions?$/i.test(rows[0]?.cells[0].trim() ?? '')) rows.shift();
  const cards: QuizCard[] = [];
  for (const { line, cells, quoted } of rows) {
    const question = cells[0].trim();
    const answers = clean((cells[1] ?? '').split(quoted[1] && !cells[1].includes(';') ? /[,、]/ : /[;；]/));
    if (!question || !answers.length) return { cards: joined(cards), badLine: line };
    cards.push({ question, answers, note: (cells[2] ?? '').trim() });
  }
  return { cards: joined(cards) };
}

const quoted = (text: string) => (/[",\n\t]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text);

/** The text of the cards for the editor. `readCards` reads it back. */
export const cardsText = (cards: QuizCard[]) =>
  cards
    .map(({ question, answers, note }) => {
      // A semicolon at the end keeps a comma inside a single answer.
      const list = answers.join('; ');
      const given = list.includes(',') && !list.includes(';') ? `${list};` : list;
      return [question, given, ...(note ? [note] : [])].map(quoted).join(', ');
    })
    .join('\n');

import type { QuizCard } from '../api/quizApi';
import { mathEndAt, splitOutsideMath } from '../utils/mathText';
import { markOf, splitFiles, withMarks, type FileKind } from './cardFiles';

export interface ReadCards {
  cards: QuizCard[];
  /** The number of the first line that is no card, from 1. */
  badLine?: number;
  /** The title and the instructions of a file that has them. */
  title?: string;
  instructions?: string;
  /** The texts that cards of a file share, by name. */
  passages?: Record<string, string>;
}

const clean = (texts: string[]) => [...new Set(texts.map((text) => text.trim()).filter(Boolean))];

/** Joins the cards with the same question, because a deck has each question once. */
function joined(cards: QuizCard[]): QuizCard[] {
  const found = new Map<string, QuizCard>();
  for (const card of cards) {
    // The answers of two sets of choices cannot be joined.
    const key = JSON.stringify([card.question, card.options, card.passage]);
    const old = found.get(key);
    if (!old) found.set(key, card);
    else
      found.set(key, {
        ...old,
        answers: clean([...old.answers, ...card.answers]),
        note: clean([old.note, card.note]).join('; '),
      });
  }
  return [...found.values()];
}

interface Row {
  line: number;
  cells: string[];
  /** The cells that were in quotes. */
  quoted: boolean[];
}

/**
 * Splits a text into rows and cells. A cell in quotes can have separators and line breaks. With
 * `keepsMath`, a formula can also have them, because the owner types cards without quotes.
 */
function readRows(text: string, separator: string, keepsMath = false): Row[] {
  const rows: Row[] = [];
  let line = 1;
  let row = { line, cells: [''], quoted: [false] };
  let isQuoted = false;
  for (let at = 0; at < text.length; at += 1) {
    const letter = text[at];
    const last = row.cells.length - 1;
    const mathEnd = keepsMath && !isQuoted ? mathEndAt(text, at) : null;
    if (mathEnd !== null) {
      const formula = text.slice(at, mathEnd);
      row.cells[last] += formula;
      line += formula.split('\n').length - 1;
      at = mathEnd - 1;
      continue;
    }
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
    const options = clean((Array.isArray(row.options) ? row.options : []).map(textOf));
    const more = extras(answers, options, Number(row.seconds));
    const passage = textOf(row.passage);
    return question && answers.length && more ? [{ question, answers, note, ...more, ...(passage && { passage }) }] : [];
  });
  const deck = isRecord(file) ? file : {};
  const passages = Object.entries(isRecord(deck.passages) ? deck.passages : {}).map(([name, value]) => [name, textOf(value)]);
  return {
    cards: joined(cards),
    title: textOf(deck.name),
    instructions: textOf(deck.instructions),
    ...(passages.length && { passages: Object.fromEntries(passages) }),
  };
}

const plainText = (input: string) => input.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');

/** The columns of the parts of a card, from 0. */
export interface CardColumns {
  question: number;
  answers: number;
  note: number | null;
  /** The columns with the names of files. The files go to the question. */
  image: number | null;
  audio: number | null;
  /** The column of the choices, with | between them. */
  options?: number;
  seconds?: number;
  /** The column with the name of a shared text. */
  passage?: number;
}

const TYPED_COLUMNS: CardColumns = { question: 0, answers: 1, note: 2, image: null, audio: null, options: 3, seconds: 4, passage: 5 };

/** The limits of the server. */
const MIN_SECONDS = 5;
const MAX_SECONDS = 600;

/**
 * The choices and the time of a card. A single text is no choice, because a file of Kotoba has other
 * columns there. Gives null when an answer is not among the choices.
 */
function extras(answers: string[], options: string[], seconds: number): Pick<QuizCard, 'options' | 'seconds'> | null {
  const hasChoices = options.length > 1;
  if (hasChoices && !answers.every((answer) => options.includes(answer))) return null;
  const isTime = Number.isInteger(seconds) && seconds >= MIN_SECONDS && seconds <= MAX_SECONDS;
  return { ...(hasChoices && { options }), ...(isTime && { seconds }) };
}

/** Semicolons or line breaks are between the answers. A cell in quotes can have commas between them, as in the files of Kotoba. */
function cardOf({ cells, quoted }: Row, columns: CardColumns): QuizCard | null {
  const cell = (column: number | null = null) => (column === null ? '' : (cells[column] ?? '').trim());
  const files = [columns.image, columns.audio].flatMap((column) => splitFiles(withMarks(cell(column))).files).map(markOf);
  const text = withMarks(cell(columns.question));
  const question = [text, ...new Set(files.filter((mark) => !text.includes(mark)))].filter(Boolean).join(' ');
  // An answer is typed, so it has no files.
  const given = splitFiles(withMarks(cell(columns.answers))).text;
  const answers = clean(splitOutsideMath(given, quoted[columns.answers] && !given.includes(';') ? /[,、\n]/ : /[;；\n]/));
  const more = extras(answers, clean(splitOutsideMath(cell(columns.options), /\|/)), Number(cell(columns.seconds)));
  const passage = cell(columns.passage);
  return question && answers.length && more
    ? { question, answers, note: withMarks(cell(columns.note)), ...more, ...(passage && { passage }) }
    : null;
}

/** The rows of a CSV or TSV file. */
export interface CardTable {
  rows: Row[];
  /** The number of columns. */
  width: number;
}

export interface TableChoice extends CardColumns {
  /** Whether the first row has the names of the columns. */
  hasNames: boolean;
}

const COLUMN_NAMES = {
  question: /^(questions?|front|word|expression|kanji|vocab(ulary)?|term)$/i,
  answers: /^(answers?|back|readings?|kana|pinyin|definition)$/i,
  note: /^(notes?|comments?|meanings?|english|translation)$/i,
  image: /^(images?|pictures?|photos?)$/i,
  audio: /^(audio|sounds?|pronunciation)$/i,
};

/** Reads the deck of a JSON file, or the table of any other file. */
export function readCardFile(input: string): { deck: ReadCards } | { table: CardTable } {
  // Anki starts its files with lines such as "#separator:tab".
  const text = plainText(input).replace(/^(#[a-z ]+:.*\n)+/i, '');
  const deck = readJson(text);
  if (deck) return { deck };
  const [firstLine] = text.trimStart().split('\n');
  // Excel puts semicolons between the cells where the comma is the decimal sign.
  const separator = text.includes('\t') ? '\t' : firstLine.includes(';') && !firstLine.includes(',') ? ';' : ',';
  const rows = readRows(text, separator);
  return { table: { rows, width: rows.reduce((width, { cells }) => Math.max(width, cells.length), 2) } };
}

/** Whether the first cells of a column name only files of one kind. */
function hasOnlyFiles({ rows }: CardTable, column: number, kind: FileKind) {
  const cells = rows.slice(0, 50).map(({ cells: row }) => splitFiles(withMarks(row[column] ?? '')));
  // The first text can be the name of the column.
  if (cells[0]?.text) cells.shift();
  const full = cells.filter(({ text, files }) => text || files.length);
  return full.length > 0 && full.every(({ text, files }) => !text && files.every((file) => file.kind === kind));
}

/** Finds the columns by their names, and the ones of files also by their cells. The other parts of a card take the free columns in order. */
export function guessColumns(table: CardTable): TableChoice {
  const { rows, width } = table;
  const names = rows[0]?.cells.map((cell) => cell.trim()) ?? [];
  const named = (part: keyof typeof COLUMN_NAMES) => {
    const column = names.findIndex((name) => COLUMN_NAMES[part].test(name));
    return column < 0 ? null : column;
  };
  const found = { question: named('question'), answers: named('answers'), note: named('note') };
  const texts: (number | null)[] = Object.values(found);
  const files = (part: 'image' | 'audio', kind: FileKind) => {
    const column = Array.from({ length: width }, (_, at) => at).find((at) => !texts.includes(at) && hasOnlyFiles(table, at, kind));
    return named(part) ?? column ?? null;
  };
  const [image, audio] = [files('image', 'image'), files('audio', 'sound')];
  const used = [...texts, image, audio];
  const free = Array.from({ length: width }, (_, column) => column).filter((column) => !used.includes(column));
  return {
    // With no other column, the file is the question, as in a listening quiz.
    question: found.question ?? (found.answers === null && free.length < 2 ? null : free.shift()) ?? audio ?? image ?? 0,
    answers: found.answers ?? free.shift() ?? 0,
    note: found.note ?? free.shift() ?? null,
    image,
    audio,
    hasNames: texts.some((column) => column !== null) || named('image') !== null || named('audio') !== null,
  };
}

/** The labels of the columns: their names, or the first text of each one. */
export const columnLabels = ({ rows, width }: CardTable, hasNames: boolean) =>
  Array.from({ length: width }, (_, column) => {
    const first = rows[0]?.cells[column]?.trim() ?? '';
    const number = `Column ${column + 1}`;
    return hasNames ? first || number : first ? `${number}: ${first}` : number;
  });

/** The cards of a table. `skipped` counts the rows without a question or an answer. */
export function tableCards({ rows }: CardTable, choice: TableChoice): { cards: QuizCard[]; skipped: number } {
  const given = choice.hasNames ? rows.slice(1) : rows;
  const cards = given.map((row) => cardOf(row, choice)).filter((card) => card !== null);
  return { cards: joined(cards), skipped: given.length - cards.length };
}

/** Reads the cards of the editor, or a pasted JSON deck of Kotoba. A row has the question, the answers, and an optional note. */
export function readCards(input: string): ReadCards {
  const text = plainText(input);
  if (/^\s*[[{]/.test(text)) {
    const deck = readJson(text);
    if (deck) return deck;
  }
  const rows = readRows(text, text.includes('\t') ? '\t' : ',', true);
  if (/^questions?$/i.test(rows[0]?.cells[0].trim() ?? '')) rows.shift();
  const cards: QuizCard[] = [];
  for (const row of rows) {
    const card = cardOf(row, TYPED_COLUMNS);
    if (!card) return { cards: joined(cards), badLine: row.line };
    cards.push(card);
  }
  return { cards: joined(cards) };
}

const quoted = (text: string) => (/[",\n\t]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text);

/** The text of the cards for the editor. `readCards` reads it back. */
export const cardsText = (cards: QuizCard[]) =>
  cards
    .map(({ question, answers, note, options = [], seconds = '', passage = '' }) => {
      // A semicolon at the end keeps a comma inside a single answer.
      const list = answers.join('; ');
      const given = list.includes(',') && !list.includes(';') ? `${list};` : list;
      const cells = [question, given, note, options.join(' | '), `${seconds}`, passage];
      while (!cells[cells.length - 1]) cells.pop();
      return cells.map(quoted).join(', ');
    })
    .join('\n');

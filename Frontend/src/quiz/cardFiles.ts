import type { QuizCard } from '../api/quizApi';
import { splitFigures } from './figures';

export type FileKind = 'image' | 'sound';

/** A file that a card names in its question or its note, as `[image:station.jpg]` or `[sound:station.mp3]`. */
export interface CardFile {
  kind: FileKind;
  name: string;
}

const MARK = /\[(image|sound):([^\]\n]+)\]/g;
const IMG_TAG = /<img\b[^>]*?\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))[^>]*>/gi;

const TYPES: Record<FileKind, string[]> = {
  image: ['jpg', 'jpeg', 'png', 'webp', 'gif', 'avif', 'bmp'],
  // Server/src/quiz_files.rs has the same types.
  sound: ['mp3', 'm4a', 'aac', 'ogg', 'oga', 'opus', 'wav', 'flac', 'webm'],
};

/** The value of `accept` for a file field. */
export const FILE_TYPES = Object.values(TYPES).flat().map((type) => `.${type}`).join(',');

export function kindOfFile(name: string): FileKind | null {
  const type = /\.([a-z0-9]+)$/i.exec(name)?.[1].toLowerCase() ?? '';
  return (Object.keys(TYPES) as FileKind[]).find((kind) => TYPES[kind].includes(type)) ?? null;
}

/** The name without its folder. A Mac writes the marks of kana as letters of their own, and NFC joins them. */
export const fileName = (path: string) => path.trim().split(/[\\/]/).pop()!.normalize('NFC');

export const markOf = ({ kind, name }: CardFile) => `[${kind}:${name}]`;

function decoded(text: string) {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

/** Writes each file of a cell as a mark: the images of Anki, its sounds, and a cell with only the name of a file. */
export function withMarks(cell: string): string {
  const text = cell.trim();
  const kind = /[[\]<>\n]/.test(text) ? null : kindOfFile(text);
  if (kind) return markOf({ kind, name: fileName(text) });
  return text
    .replace(IMG_TAG, (_, double, single, plain) =>
      markOf({ kind: 'image', name: fileName(decoded(double ?? single ?? plain)) }),
    )
    .replace(MARK, (_, kind: FileKind, name: string) => markOf({ kind, name: fileName(name) }));
}

/** Takes the files and the pictures of the app out of a text. */
export function splitFiles(input: string): { text: string; files: CardFile[]; figures: string[] } {
  const { text, figures } = splitFigures(input);
  const files = [...text.matchAll(MARK)].map(([, kind, name]) => ({ kind: kind as FileKind, name }));
  return { text: files.length ? text.replace(MARK, ' ').replace(/ {2,}/g, ' ').trim() : text, files, figures };
}

/** The files that the cards name, each one once. */
export function filesOf(cards: Pick<QuizCard, 'question' | 'note'>[]): CardFile[] {
  const found = new Map<string, CardFile>();
  for (const { question, note } of cards) {
    for (const file of [...splitFiles(question).files, ...splitFiles(note).files]) found.set(markOf(file), file);
  }
  return [...found.values()];
}

export const fileUrl = (deckId: string, name: string) =>
  `/api/quiz/decks/${deckId}/files/${encodeURIComponent(name)}`;

/** Calls `work` for each item, a few at once. The first failure stops the rest. */
export async function forEachAtOnce<T>(items: T[], work: (item: T) => Promise<void>, atOnce = 4) {
  const waiting = [...items];
  const next = async () => {
    for (let item = waiting.shift(); item !== undefined; item = waiting.shift()) {
      try {
        await work(item);
      } catch (error) {
        waiting.length = 0;
        throw error;
      }
    }
  };
  const results = await Promise.allSettled(Array.from({ length: atOnce }, next));
  const failure = results.find((result) => result.status === 'rejected');
  if (failure) throw failure.reason;
}

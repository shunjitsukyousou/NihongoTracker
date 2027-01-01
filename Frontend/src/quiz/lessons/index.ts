import type { DeckIndex, DeckNode } from '../deckTree';
import quizzes from './quizzes.txt?raw';

/** More lessons than this are too much to read before one quiz. */
const MAX_LESSONS = 3;

const NONE = '-';

/** The lessons by the name of a quiz or a group of the app. */
export const LESSONS_OF: ReadonlyMap<string, string[]> = new Map(
  quizzes.split('\n').filter((line) => line.includes(' | ')).map((line) => {
    const [name, lessons] = line.split(' | ');
    return [name.trim(), lessons.split(',').map((lesson) => lesson.trim()).filter((lesson) => lesson !== NONE)];
  }),
);

/** The lessons of one quiz: its own ones, or the ones of the nearest group above it. */
export function ownLessons(node: DeckNode): string[] {
  for (let next: DeckNode | null = node; next; next = next.parent) {
    // A quiz of the app gets another name beside an own quiz with its name.
    const lessons = next.deck.source === 'app' ? LESSONS_OF.get(next.deck.name.replace(/-app$/, '')) : undefined;
    if (lessons) return lessons;
  }
  return [];
}

/** The quizzes of the app in a quiz: itself, or the ones below it. */
const quizzesIn = ({ byId }: DeckIndex, id: string) => {
  const node = byId.get(id);
  return node ? [...node.generators, ...node.banks].flatMap((quiz) => byId.get(quiz) ?? []) : [];
};

/** The lessons of some quizzes. None when there are too many, as for a large group. */
export function lessonsOf(index: DeckIndex, ids: string[]): string[] {
  const lessons = [...new Set(ids.flatMap((id) => quizzesIn(index, id)).flatMap(ownLessons))];
  return lessons.length > MAX_LESSONS ? [] : lessons;
}

/** The lessons of some quizzes that are new to the owner: no quiz with the same lesson has an answer. */
export function newLessons(index: DeckIndex, ids: string[], answered: (id: string) => boolean): string[] {
  const lessons = lessonsOf(index, ids);
  if (!lessons.length) return [];
  const known = new Set([...index.byId.values()].filter(({ deck }) => answered(deck._id)).flatMap(ownLessons));
  return lessons.filter((lesson) => !known.has(lesson));
}

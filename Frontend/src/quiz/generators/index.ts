import type { QuizCard, QuizDeck, QuizMistake } from '../../api/quizApi';
import { math } from './math';
import { physics } from './physics';
import type { Generator, Group } from './quiz';
import { Dice } from './tools';

/** The subjects of a new database have fixed IDs. `Stem/src/seeds.rs` gives them. */
const MATH = '57e000000000010000000000';
const PHYSICS = '57e000000000020000000000';

const SUBJECTS: { channel: string; groups: Group[] }[] = [
  { channel: MATH, groups: math },
  { channel: PHYSICS, groups: physics },
];

/** An ID of 24 letters from the name, because all computers and all reports must use the same one. */
export function idOf(channel: string, name: string) {
  const text = `${channel}/${name}`;
  const part = (seed: number) => {
    let hash = seed;
    for (let at = 0; at < text.length; at += 1) {
      hash = Math.imul(hash ^ text.charCodeAt(at), 0x01000193);
      hash ^= hash >>> 15;
    }
    return (hash >>> 0).toString(16).padStart(8, '0');
  };
  return `${part(0x811c9dc5)}${part(0x1b873593)}${part(0x5bd1e995)}`;
}

/** The quizzes of the app that make their problems, as decks without cards. */
export const GENERATED_DECKS: QuizDeck[] = [];
const byId = new Map<string, Generator>();

for (const { channel, groups } of SUBJECTS) {
  const add = (entry: Generator | Group, parent: string | null) => {
    const id = idOf(channel, entry.name);
    const instructions = 'make' in entry ? entry.ask : '';
    GENERATED_DECKS.push({ _id: id, channel, parent, name: entry.name, title: entry.title, instructions, cards: 0, createdAt: '', updatedAt: '', source: 'app' });
    if ('make' in entry) byId.set(id, entry);
    else entry.parts.forEach((part) => add(part, id));
  };
  groups.forEach((group) => add(group, null));
}

export const isGenerator = (id: string) => byId.has(id);
export const generatorOf = (id: string) => byId.get(id);

/** The quizzes of the app for a channel. One with the name of an own quiz gets another name. */
export function generatedDecks(channel: string, own: QuizDeck[]): QuizDeck[] {
  const names = new Set(own.map(({ name }) => name));
  return GENERATED_DECKS.filter((deck) => deck.channel === channel).map((deck) =>
    names.has(deck.name) ? { ...deck, name: `${deck.name}-app` } : deck,
  );
}

/** The mistakes with the titles of the quizzes of the app, without the quizzes that are gone. */
export const readMistakes = (mistakes: QuizMistake[]) =>
  mistakes.flatMap((mistake) => {
    const deckTitle = mistake.generated ? byId.get(mistake.deckId)?.title : mistake.deckTitle;
    return deckTitle === undefined ? [] : [{ ...mistake, deckTitle }];
  });

/** For a mix: it shows the title of the whole mix, and a formula alone does not say what to find. */
export function withTitles<Card extends { deckId: string; instructions?: string }>(cards: Card[]): Card[] {
  return cards.map((card) => {
    const title = byId.get(card.deckId)?.title;
    return title ? { ...card, instructions: `${title}：${card.instructions}` } : card;
  });
}

export type GeneratedCard = QuizCard & { deckId: string; instructions: string; seconds: number };

/** Makes a new problem of a quiz, or gives null for an ID that is no generator. */
export function makeProblem(id: string, random = Math.random): GeneratedCard | null {
  const generator = byId.get(id);
  if (!generator) return null;
  const { q, a, note = '' } = generator.make(new Dice(random));
  const { kind } = generator;
  const answers = (Array.isArray(a) ? a : [a]).map((answer) => (kind === 'word' ? `${answer}` : `$${answer}$`));
  return {
    deckId: id,
    question: q,
    answers,
    note,
    instructions: generator.ask,
    seconds: generator.seconds,
    generated: true,
    ...(kind !== 'word' && kind !== 'number' && { check: kind }),
  };
}

/**
 * Makes `count` problems of these quizzes. Each quiz comes as often as the others, and a question
 * does not come twice as long as its quiz has others.
 */
export function makeProblems(ids: string[], count: number, random = Math.random): GeneratedCard[] {
  const dice = new Dice(random);
  const known = new Set<string>();
  const cards: GeneratedCard[] = [];
  while (ids.length && cards.length < count) {
    for (const id of dice.shuffled(ids).slice(0, count - cards.length)) {
      let card = makeProblem(id, random);
      if (!card) return cards;
      for (let tries = 0; tries < 20 && known.has(id + card.question); tries += 1) card = makeProblem(id, random)!;
      known.add(id + card.question);
      cards.push(card);
    }
  }
  return cards;
}

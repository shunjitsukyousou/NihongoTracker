import type { QuizCard, QuizDeck, QuizMistake } from '../../api/quizApi';
import { letterOf } from '../answers';
import { chinese } from './chinese';
import { math } from './math';
import { physics } from './physics';
import type { Bank, Generator, Group, Problem, Question } from './quiz';
import { Dice } from './tools';

/** The subjects of a new database have fixed IDs. `Stem/src/seeds.rs` gives them. */
const MATH = '57e000000000010000000000';
const PHYSICS = '57e000000000020000000000';

const SUBJECTS: { channel: string; groups: Group[] }[] = [
  { channel: MATH, groups: math },
  { channel: PHYSICS, groups: physics },
  { channel: 'zh', groups: chinese },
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

/** The quizzes of the app as decks. Only the ones that keep their questions have a number of cards. */
export const GENERATED_DECKS: QuizDeck[] = [];
const byId = new Map<string, Generator>();
const banks = new Map<string, Bank>();

for (const { channel, groups } of SUBJECTS) {
  const add = (entry: Generator | Bank | Group, parent: string | null) => {
    const id = idOf(channel, entry.name);
    const instructions = 'ask' in entry ? entry.ask : '';
    const cards = 'questions' in entry ? entry.questions.length : 0;
    GENERATED_DECKS.push({ _id: id, channel, parent, name: entry.name, title: entry.title, instructions, cards, createdAt: '', updatedAt: '', source: 'app' });
    if ('make' in entry) byId.set(id, entry);
    else if ('questions' in entry) banks.set(id, entry);
    else entry.parts.forEach((part) => add(part, id));
  };
  groups.forEach((group) => add(group, null));
}

export const isGenerator = (id: string) => byId.has(id);
export const generatorOf = (id: string) => byId.get(id);
/** The time for a question of a quiz of the app, or undefined for another quiz. */
export const secondsFor = (id: string) => (byId.get(id) ?? banks.get(id))?.seconds;
const titleOf = (id: string) => (byId.get(id) ?? banks.get(id))?.title;

/** The text of a question that a quiz keeps. The reports do not have it. */
export const passageOf = (id: string, variant?: string) => banks.get(id)?.questions.find((question) => question.id === variant)?.passage;

/** The quizzes of the app for a channel. One with the name of an own quiz gets another name. */
export function generatedDecks(channel: string, own: QuizDeck[]): QuizDeck[] {
  const names = new Set(own.map(({ name }) => name));
  return GENERATED_DECKS.filter((deck) => deck.channel === channel).map((deck) =>
    names.has(deck.name) ? { ...deck, name: `${deck.name}-app` } : deck,
  );
}

const isGone = ({ deckId, variant }: QuizMistake) =>
  banks.has(deckId) && !banks.get(deckId)!.questions.some(({ id }) => id === variant);

/** The mistakes with the titles of the quizzes of the app, without the quizzes and the questions that are gone. */
export const readMistakes = (mistakes: QuizMistake[]) =>
  mistakes.flatMap((mistake) => {
    const deckTitle = mistake.generated ? titleOf(mistake.deckId) : mistake.deckTitle;
    return deckTitle === undefined || isGone(mistake) ? [] : [{ ...mistake, deckTitle }];
  });

/** For a mix: it shows the title of the whole mix, and a formula alone does not say what to find. */
export function withTitles<Card extends { deckId: string; instructions?: string }>(cards: Card[]): Card[] {
  return cards.map((card) => {
    const title = titleOf(card.deckId);
    return title ? { ...card, instructions: `${title}：${card.instructions}` } : card;
  });
}

export type GeneratedCard = QuizCard & { deckId: string; instructions: string; seconds: number };

/** A card of a question. `places` has the new order of its choices. */
function cardOf(deckId: string, { ask, seconds }: Bank, question: Question, places: number[]): GeneratedCard {
  const { id, q, options, answer, note, passage } = question;
  const letters = (list: string) => list.split(',').map((place) => letterOf(places.indexOf(Number(place) - 1))).sort().join('、');
  return {
    deckId,
    question: q,
    answers: [options[answer]],
    note: note.replace(/\{([\d,]+)\}/g, (_, list: string) => `${letters(list)} `),
    options: places.map((place) => options[place]),
    instructions: ask,
    seconds,
    generated: true,
    variant: id,
    ...(passage && { passage }),
  };
}

const placesOf = ({ options, isOrdered }: Question, dice: Dice) => {
  const places = options.map((_, place) => place);
  return isOrdered ? places : dice.shuffled(places);
};

/** All questions of a quiz that keeps them, with their choices in a new order. None for another quiz. */
export function bankCards(id: string, random = Math.random): GeneratedCard[] {
  const bank = banks.get(id);
  if (!bank) return [];
  const dice = new Dice(random);
  // The blanks of one text have the same words as choices, so the words keep one order for all of them.
  const shared = new Map<string, number[]>();
  return bank.questions.map((question) => {
    const key = question.passage && JSON.stringify([question.passage, question.options]);
    const places = (key && shared.get(key)) || placesOf(question, dice);
    if (key) shared.set(key, places);
    return cardOf(id, bank, question, places);
  });
}

/** Gives one question of a quiz that keeps them: the one with this ID, or one that is not in `asked`. */
function questionOf(id: string, bank: Bank, dice: Dice, variant?: string, asked: string[] = []) {
  const others = bank.questions.filter((question) => !asked.includes(question.id));
  const question = variant ? bank.questions.find((known) => known.id === variant) : dice.pick(others.length ? others : bank.questions);
  return question ? cardOf(id, bank, question, placesOf(question, dice)) : null;
}

/** The question of a mistake again, or a new problem of its quiz. */
export function problemOfMistake({ deckId, variant }: Pick<QuizMistake, 'deckId' | 'variant'>, random = Math.random) {
  const bank = banks.get(deckId);
  return bank ? questionOf(deckId, bank, new Dice(random), variant) : makeProblem(deckId, random);
}

/** One more problem of a quiz. A quiz that keeps its questions gives one that is not in `asked`, as long as it has one. */
export function anotherProblem(id: string, asked: string[], random = Math.random) {
  const bank = banks.get(id);
  return bank ? questionOf(id, bank, new Dice(random), undefined, asked) : makeProblem(id, random);
}

/** Makes a new problem of a quiz, or gives null for an ID that is no generator. */
export function makeProblem(id: string, random = Math.random): GeneratedCard | null {
  const generator = byId.get(id);
  return generator ? cardOfProblem(id, generator.make(new Dice(random))) : null;
}

/** The card of a problem that the quiz with this ID made. */
export function cardOfProblem(id: string, { q, a, note = '' }: Problem): GeneratedCard {
  const generator = byId.get(id)!;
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

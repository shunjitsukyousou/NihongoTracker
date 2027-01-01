import type { DeckIndex, DeckNode } from './deckTree';
import { bankCards, generatorOf, makeProblem } from './generators';
import { makeChoiceProblem } from './generators/choices';
import type { MockPaper } from './mock';
import { pickCards, type RunCard } from './run';

// Import this file only from the page of the quizzes, because of the generators.

const MATH = '57e000000000010000000000';
const PHYSICS = '57e000000000020000000000';

interface Exam {
  minutes: number;
  questions: number;
  points: number;
  /** The last questions are the longest ones and give more points. */
  hard?: { questions: number; points: number };
  /** The owner can type the answers. The real exam has choices in each subject. */
  canType?: boolean;
  /** The questions of each topic in a real paper, on average. The names are the ones of the groups, in the order of the paper. */
  topics: Record<string, number>;
}

/** The shape of the real CSCA papers. `catalog.json` of `pack-csca` has the numbers. */
const EXAMS: Record<string, Exam> = {
  [MATH]: {
    minutes: 60, questions: 48, points: 2, hard: { questions: 8, points: 2.5 }, canType: true,
    topics: {
      sets: 2.14, inequalities: 3.29, functions: 5.71, 'exp-log': 3.14, trigonometry: 10.14, sequences: 6.71,
      'analytic-geometry': 9.71, conics: 3.86, vectors: 1.29, 'complex-numbers': 1, probability: 1,
    },
  },
  [PHYSICS]: {
    minutes: 60, questions: 48, points: 2, hard: { questions: 8, points: 2.5 }, canType: true,
    topics: {
      // The pack has the forces and the laws of Newton as one topic with 9.4 questions.
      kinematics: 6.6, forces: 4.7, 'newton-laws': 4.7, 'circular-motion': 3.8, 'work-energy': 4.8, 'momentum-impulse': 2.4, waves: 2.2,
      electrostatics: 7.4, circuits: 2.8, 'magnetic-field': 3, induction: 2, gases: 1.6, optics: 2,
    },
  },
  zh: {
    minutes: 90, questions: 80, points: 1.25,
    topics: { characters: 7.5, 'word-choice': 21.25, 'similar-words': 9, 'passage-words': 11.25, sentences: 20.5, reading: 10.5 },
  },
};

/** A topic where a text comes with all its questions, and their number. */
const WHOLE_TEXTS: Record<string, number> = { 'passage-words': 5 };

/** A shorter problem is a single step, and a real paper has few of them. */
const MIN_SECONDS = 30;

export const examOf = (channel: string): Exam | undefined => EXAMS[channel];

/** Shares `count` questions by the weights. The rest goes to random topics, more often to the ones that miss more. */
export function shareOut(weights: Record<string, number>, count: number, random: () => number): Map<string, number> {
  const sum = Object.values(weights).reduce((total, weight) => total + weight, 0);
  const wanted = Object.entries(weights).map(([name, weight]) => [name, (weight * count) / sum] as const);
  const shares = new Map(wanted.map(([name, share]) => [name, Math.floor(share)]));
  const rest = count - [...shares.values()].reduce((total, share) => total + share, 0);
  for (const name of pickWeighted(wanted.map(([key, share]) => [key, share % 1]), rest, random)) shares.set(name, shares.get(name)! + 1);
  return shares;
}

/** `count` different items. One with a larger weight comes more often. */
function pickWeighted<T>(items: [T, number][], count: number, random: () => number): T[] {
  const left = [...items];
  const picked: T[] = [];
  while (picked.length < count && left.length) {
    let point = random() * left.reduce((sum, [, weight]) => sum + weight, 0);
    const found = left.findIndex(([, weight]) => (point -= weight) < 0);
    picked.push(left.splice(found < 0 ? left.length - 1 : found, 1)[0][0]);
  }
  return picked;
}

const secondsOf = (id: string) => generatorOf(id)?.seconds ?? 0;

/** Problems of different quizzes, more often of the ones with more steps. A quiz that gives no problem is left out. */
function problemsOf(node: DeckNode, count: number, make: (id: string) => RunCard | null, random: () => number): RunCard[] {
  const longest = [...node.generators].sort((a, b) => secondsOf(b) - secondsOf(a));
  const long = longest.filter((id) => secondsOf(id) >= MIN_SECONDS);
  const pool = long.length >= count * 2 ? long : longest.slice(0, count * 2);
  const order = pickWeighted(pool.map((id) => [id, secondsOf(id)]), pool.length, random);
  const cards: RunCard[] = [];
  for (const id of [...order, ...longest.filter((id) => !pool.includes(id))]) {
    if (cards.length === count) break;
    const card = make(id);
    if (card) cards.push(card);
  }
  return cards;
}

/** The place of a topic of an exam in the tree of its channel. */
const topicNode = ({ byId }: DeckIndex, name: string) =>
  [...byId.values()].find(({ deck }) => deck.source === 'app' && deck.name.replace(/-app$/, '') === name);

/** The name of the topic that an exam counts a quiz for. */
export function topicTitle(index: DeckIndex, channel: string, deckId: string): string {
  const topics = examOf(channel)?.topics ?? {};
  let node = index.byId.get(deckId) ?? null;
  while (node && !(node.deck.name.replace(/-app$/, '') in topics)) node = node.parent;
  return node?.deck.title ?? 'Other';
}

/**
 * The quizzes that the exam of a channel needs. The topic where one quiz stands for the most questions of a
 * real paper comes first. The quizzes of a topic keep their order, from easy to hard.
 */
export function examQuizzes(channel: string, index: DeckIndex): string[] {
  const topics = Object.entries(examOf(channel)?.topics ?? {}).flatMap(([name, questions]) => {
    const node = topicNode(index, name);
    const ids = node ? [...node.generators, ...node.banks] : [];
    return ids.length ? [{ ids, worth: questions / ids.length }] : [];
  });
  return topics.sort((a, b) => b.worth - a.worth).flatMap(({ ids }) => ids);
}

export const EXAM_CHANNELS = Object.keys(EXAMS);

/** A new paper for a channel with an exam, in the mix of topics of the real ones. With `hasChoices`, its problems have the choices A to D. */
export function makePaper(channel: string, index: DeckIndex, hasChoices = false, random = Math.random): MockPaper {
  const { minutes, questions, points, hard, topics } = EXAMS[channel];
  const shares = shareOut(topics, questions, random);
  for (const [name, size] of Object.entries(WHOLE_TEXTS)) {
    const share = shares.get(name);
    if (share === undefined) continue;
    const whole = Math.round(share / size) * size;
    const largest = [...shares].filter(([other]) => other !== name).sort(([, a], [, b]) => b - a)[0][0];
    shares.set(name, whole).set(largest, shares.get(largest)! + share - whole);
  }
  const cards = [...shares].flatMap(([name, count]) => {
    const node = topicNode(index, name)!;
    return node.generators.length ? problemsOf(node, count, (id) => (hasChoices ? makeChoiceProblem(id, random) : makeProblem(id, random)), random) : pickCards(node.banks.flatMap((id) => bankCards(id, random)), count, random);
  });
  const byLength = cards.map((_, place) => place).sort((a, b) => (cards[b].seconds ?? 0) - (cards[a].seconds ?? 0));
  const last = new Set(byLength.slice(0, hard?.questions ?? 0));
  const part = (isHard: boolean) => cards.filter((_, place) => last.has(place) === isHard);
  return {
    minutes,
    ...(hasChoices && { hasChoices }),
    questions: [...part(false).map((card) => ({ card, points })), ...part(true).map((card) => ({ card, points: hard?.points ?? points }))],
  };
}

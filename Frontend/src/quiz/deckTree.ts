import type { QuizDeck } from '../api/quizApi';
import { plural } from '../utils/plural';

/** A quiz with the quizzes in it. */
export interface DeckNode {
  deck: QuizDeck;
  parent: DeckNode | null;
  children: DeckNode[];
  /** The cards of this quiz and of all quizzes below it. */
  cards: number;
  /** The number of quizzes below it, on all levels. */
  quizzes: number;
  /** The quizzes that make their problems: this one and the ones below it. */
  generators: string[];
  /** The quizzes of the app that keep their questions, which `cards` counts: this one and the ones below it. */
  banks: string[];
  /** The titles above it and its own words, for the search. */
  text: string;
}

/** The quizzes of one channel. There can be thousands, so make it once for each list from the server. */
export interface DeckIndex {
  tops: DeckNode[];
  byId: ReadonlyMap<string, DeckNode>;
}

const titles = new Intl.Collator(undefined, { numeric: true });

const searchable = (text: string) => text.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/**
 * Puts each quiz below the one that holds it. The sync can bring a quiz without its parent, or join
 * two changes into a circle. Such a quiz goes to the top, so none is lost.
 */
export function buildDeckIndex(decks: QuizDeck[]): DeckIndex {
  const ids = new Set(decks.map(({ _id }) => _id));
  const below = new Map<string, QuizDeck[]>();
  // The quizzes of the app come last, in their own order, which goes from easy to hard.
  const own = decks.filter(({ source }) => !source).sort((a, b) => titles.compare(a.title, b.title));
  const sorted = [...own, ...decks.filter(({ source }) => source)];
  const tops: QuizDeck[] = [];
  for (const deck of sorted) {
    if (!deck.parent || !ids.has(deck.parent)) tops.push(deck);
    else if (below.has(deck.parent)) below.get(deck.parent)!.push(deck);
    else below.set(deck.parent, [deck]);
  }
  const byId = new Map<string, DeckNode>();
  const nodeOf = (deck: QuizDeck, parent: DeckNode | null): DeckNode => {
    const text = `${parent?.text ?? ''} ${searchable(`${deck.title} ${deck.name}`)}`;
    const node: DeckNode = { deck, parent, children: [], cards: deck.cards, quizzes: 0, generators: [], banks: [], text };
    byId.set(deck._id, node);
    for (const child of below.get(deck._id) ?? []) {
      if (byId.has(child._id)) continue;
      const made = nodeOf(child, node);
      node.children.push(made);
      node.cards += made.cards;
      node.quizzes += made.quizzes + 1;
      node.generators.push(...made.generators);
      node.banks.push(...made.banks);
    }
    if (deck.source && !node.children.length) (deck.cards ? node.banks : node.generators).push(deck._id);
    return node;
  };
  const nodes = tops.map((deck) => nodeOf(deck, null));
  for (const deck of sorted) if (!byId.has(deck._id)) nodes.push(nodeOf(deck, null));
  return { tops: nodes, byId };
}

/** The quizzes that hold this one, from the top. */
export function nodesAbove(node: DeckNode): DeckNode[] {
  const above: DeckNode[] = [];
  for (let next = node.parent; next; next = next.parent) above.unshift(next);
  return above;
}

export const cardCount = (cards: number) => `${cards.toLocaleString()} ${plural(cards, 'card', 'cards')}`;

const quizCount = (quizzes: number) => `${quizzes.toLocaleString()} ${plural(quizzes, 'quiz', 'quizzes')}`;

/** What is in a quiz: "20 cards", "20 cards in 3 quizzes", or "New problems each time". */
export function sizeText({ cards, quizzes, generators }: DeckNode) {
  if (generators.length) return quizzes ? quizCount(generators.length) : 'New problems each time';
  return quizzes ? `${cardCount(cards)} in ${quizCount(quizzes)}` : cardCount(cards);
}

/** What is in a mix. */
export function mixText(mix: DeckNode[]) {
  const cards = mix.reduce((sum, node) => sum + node.cards, 0);
  const generators = mix.reduce((sum, node) => sum + node.generators.length, 0);
  return [cards || !generators ? cardCount(cards) : '', generators ? `${quizCount(generators)} with new problems` : ''].filter(Boolean).join(', ');
}

export const pathText = (nodes: DeckNode[]) => nodes.map(({ deck }) => deck.title).join(' › ');

/** Whether a quiz is the other one or is inside it. */
export const isWithin = (node: DeckNode, id: string) =>
  node.deck._id === id || nodesAbove(node).some(({ deck }) => deck._id === id);

/**
 * The quizzes with all words of a search. A word can also be in a title above, as in "square area".
 * The best ones are first: the exact name, then the start of a title or a name, then a word in them.
 */
export function searchDecks({ byId }: DeckIndex, query: string): DeckNode[] {
  const wanted = searchable(query).trim();
  const words = wanted.split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const rank = ({ deck }: DeckNode) => {
    const own = [searchable(deck.name), searchable(deck.title)];
    if (own.includes(wanted)) return 0;
    if (own.some((text) => text.startsWith(wanted))) return 1;
    return own.some((text) => words.some((word) => text.includes(word))) ? 2 : 3;
  };
  return [...byId.values()]
    .filter(({ text }) => words.every((word) => text.includes(word)))
    .map((node) => ({ node, rank: rank(node) }))
    .sort((a, b) => a.rank - b.rank)
    .map(({ node }) => node);
}

/** What is typed so far of the last quiz in "!quiz square+cir", with the text before it. Null in another message. */
export function openName(message: string) {
  const match = /^(\s*!quiz\s+(?:[^\s+]+\s*\+\s*)*)([^\s+]*)$/i.exec(message.normalize('NFKC'));
  return match && { before: match[1], typed: match[2] };
}

const MAX_SUGGESTIONS = 8;

/** The quizzes that can complete a message. None when the name is complete already. */
export function suggestDecks(index: DeckIndex, message: string): DeckNode[] {
  const open = openName(message);
  if (!open) return [];
  const used = new Set(open.before.toLowerCase().split(/[\s+]+/));
  const found = open.typed ? searchDecks(index, open.typed) : index.tops;
  if (found[0]?.deck.name === open.typed.toLowerCase()) return [];
  return found.filter(({ deck }) => !used.has(deck.name)).slice(0, MAX_SUGGESTIONS);
}

export const completed = (message: string, { deck }: DeckNode) => `${openName(message)?.before ?? '!quiz '}${deck.name}`;

/** Adds a quiz to the mix, or removes it. A quiz has the ones in it already, so they leave the mix. */
export function toggleInMix(mix: DeckNode[], node: DeckNode): DeckNode[] {
  const { _id: id } = node.deck;
  if (mix.some(({ deck }) => deck._id === id)) return mix.filter(({ deck }) => deck._id !== id);
  return [...mix.filter((other) => !isWithin(other, id)), node];
}

/**
 * The names that start exactly these quizzes. A quiz that only holds others stands for them when all of
 * them are wanted, so the command stays short.
 */
export function namesFor(index: DeckIndex, ids: ReadonlySet<string>): string[] {
  const isWanted = ({ deck, children }: DeckNode): boolean =>
    children.every(isWanted) && (ids.has(deck._id) || (children.length > 0 && !deck.cards));
  const visit = (node: DeckNode): string[] =>
    isWanted(node) || (ids.has(node.deck._id) && node.deck.cards > 0) ? [node.deck.name] : node.children.flatMap(visit);
  return index.tops.flatMap(visit);
}

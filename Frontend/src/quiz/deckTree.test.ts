import { expect, it } from 'vitest';
import type { QuizDeck } from '../api/quizApi';
import { buildDeckIndex, completed, mixText, namesFor, nodesAbove, pathText, searchDecks, sizeText, suggestDecks, toggleInMix, type DeckIndex } from './deckTree';

const deck = (id: string, parent: string | null, cards = 1, title = id): QuizDeck => ({
  _id: id, parent, cards, name: id, title, channel: 'ja', instructions: '', createdAt: '', updatedAt: '',
});
const geometry = buildDeckIndex([
  deck('geometry', null, 0), deck('plane', 'geometry', 2),
  deck('square', 'plane', 3), deck('square-area', 'square', 1, 'Área'),
  deck('circle', 'plane', 4), deck('circle-area', 'circle', 1, 'Área'),
]);
const outline = ({ byId }: DeckIndex) => [...byId.values()].map((node) => `${pathText([...nodesAbove(node), node])} ${node.cards}`);
const names = (nodes: { deck: QuizDeck }[]) => nodes.map((node) => node.deck.name);
const node = (id: string) => geometry.byId.get(id)!;

it('counts the cards and the quizzes of all levels below', () => {
  expect(outline(geometry).slice(0, 3)).toEqual(['geometry 11', 'geometry › plane 11', 'geometry › plane › circle 5']);
  expect(node('geometry').quizzes).toBe(5);
});

it('orders numbers in titles by their value', () => {
  expect(outline(buildDeckIndex([deck('unit 10', null), deck('unit 2', null)]))).toEqual(['unit 2 1', 'unit 10 1']);
});

it('puts the quizzes of the app last, in their own order, and says what is in them', () => {
  const app = (id: string, parent: string | null): QuizDeck => ({ ...deck(id, parent, 0), source: 'app' });
  const { byId, tops } = buildDeckIndex([app('roots', null), app('simplify', 'roots'), app('add', 'roots'), deck('zebra', null, 2)]);
  expect(names(tops)).toEqual(['zebra', 'roots']);
  expect(byId.get('roots')!.generators).toEqual(['simplify', 'add']);
  expect([...byId.values()].map(sizeText)).toEqual(['2 cards', '2 quizzes', 'New problems each time', 'New problems each time']);
  expect(mixText(tops)).toBe('2 cards, 2 quizzes with new problems');
  expect(mixText([byId.get('add')!])).toBe('1 quiz with new problems');
});

it('counts the questions of a quiz of the app that keeps them as cards', () => {
  const app = (id: string, parent: string | null, cards: number): QuizDeck => ({ ...deck(id, parent, cards), source: 'app' });
  const { byId, tops } = buildDeckIndex([app('words', null, 0), app('synonyms', 'words', 13), app('antonyms', 'words', 12)]);
  expect([...byId.values()].map(sizeText)).toEqual(['25 cards in 2 quizzes', '13 cards', '12 cards']);
  expect([byId.get('words')!.banks, byId.get('words')!.generators]).toEqual([['synonyms', 'antonyms'], []]);
  expect(mixText(tops)).toBe('25 cards');
});

it('keeps a quiz without its parent, and the quizzes of a circle', () => {
  expect(outline(buildDeckIndex([deck('a', 'gone'), deck('b', 'c'), deck('c', 'b')]))).toEqual(['a 1', 'b 2', 'b › c 1']);
});

it('finds a quiz by its words and the ones above it, the best first', () => {
  expect(names(searchDecks(geometry, 'square area'))).toEqual(['square-area']);
  expect(names(searchDecks(geometry, 'SQUARE'))).toEqual(['square', 'square-area']);
  expect(names(searchDecks(geometry, 'ａｒｅａ'))).toEqual(['circle-area', 'square-area']);
  expect(searchDecks(geometry, ' ')).toEqual([]);
});

it('completes the last name of a command', () => {
  expect(names(suggestDecks(geometry, '!quiz '))).toEqual(['geometry']);
  expect(names(suggestDecks(geometry, '!quiz circle + squ'))).toEqual(['square', 'square-area']);
  expect(names(suggestDecks(geometry, '!quiz circle+c')), 'a quiz of the mix comes once').not.toContain('circle');
  expect(suggestDecks(geometry, '!quiz square')).toEqual([]);
  expect(suggestDecks(geometry, '!quiz squ 20')).toEqual([]);
  expect(suggestDecks(geometry, 'squ')).toEqual([]);
  expect(completed('！quiz circle ＋ squ', node('square'))).toBe('!quiz circle + square');
});

it('leaves out of the mix what a chosen quiz holds', () => {
  const mix = [node('square-area'), node('circle')];
  expect(names(toggleInMix(mix, node('square')))).toEqual(['circle', 'square']);
  expect(names(toggleInMix(mix, node('circle')))).toEqual(['square-area']);
});

it('stays fast with thousands of quizzes', () => {
  const many = Array.from({ length: 10_000 }, (_, n) => deck(`q${n}`, n < 10 ? null : `q${Math.floor(n / 10)}`));
  const start = performance.now();
  const index = buildDeckIndex(many);
  expect(index.byId.size).toBe(10_000);
  expect(searchDecks(index, 'q999')[0].deck.name).toBe('q999');
  expect(performance.now() - start).toBeLessThan(1000);
});

it('names the quizzes of a skill with as few words as it can', () => {
  const app = (id: string, parent: string | null): QuizDeck => ({ ...deck(id, parent, 0), source: 'app' });
  const index = buildDeckIndex([app('roots', null), app('simplify', 'roots'), app('add', 'roots'), app('sets', null), app('union', 'sets'), app('list', 'sets'), deck('own', null, 2)]);
  expect(namesFor(index, new Set(['simplify', 'add', 'union', 'own']))).toEqual(['own', 'roots', 'union']);
  expect(namesFor(index, new Set())).toEqual([]);
});

import { expect, it } from 'vitest';
import type { QuizDeck } from '../api/quizApi';
import { buildDeckIndex } from './deckTree';
import { conquestNumbers, namesOf, quizBuckets, rightPercent, sumDays } from './quizStats';

const day = (name: string, answers: number, right: number) => ({ day: name, quizzes: 1, answers, right, firstTry: right, seconds: answers * 3 });

it('adds the days, and gives the part of the right answers', () => {
  const sums = sumDays([day('2026-12-01', 10, 5), day('2026-12-03', 20, 19)]);
  expect(sums).toEqual({ quizzes: 2, answers: 30, right: 24, firstTry: 24, seconds: 90 });
  expect(rightPercent(sums)).toBe(80);
  expect(rightPercent(sumDays([]))).toBeNull();
});

it('puts the days into the parts of the chart, also the empty ones', () => {
  const days = [day('2026-12-01', 10, 5), day('2026-12-03', 20, 19)];
  expect(quizBuckets(days, '2026-12-01', '2026-12-03').map(({ sums }) => sums.answers)).toEqual([10, 0, 20]);
  const months = quizBuckets(days, '2026-09-01', '2026-12-31');
  expect(months.map(({ sums }) => sums.quizzes)).toEqual([0, 0, 0, 2]);
});

it('counts the quizzes of the app in a conquest', () => {
  const deck = (id: string, cards: number, parent: string | null = null, source?: 'app'): QuizDeck => ({
    _id: id, channel: 'm', name: id, title: id, instructions: '', parent, cards, createdAt: '', updatedAt: '', source,
  });
  const index = buildDeckIndex([deck('own', 5), deck('algebra', 0, null, 'app'), deck('add', 0, 'algebra', 'app'), deck('minus', 0, 'algebra', 'app')]);
  const state = { decks: ['algebra', 'own'], title: 'Mix', total: 5, conquered: 2, generators: ['add', 'gone'], lastAt: '' };
  expect(namesOf(index, state.decks)).toEqual(['algebra', 'own']);
  expect(conquestNumbers(state, index)).toEqual({ total: 7, conquered: 3 });
  expect(conquestNumbers({ ...state, decks: ['algebra', 'gone'] }, index)).toBeNull();
  const words = buildDeckIndex([deck('words', 0, null, 'app'), deck('synonyms', 13, 'words', 'app'), deck('add', 0, 'words', 'app')]);
  const done = ['synonyms:n01', 'synonyms:n02', 'antonyms:n01', 'add', 'synonyms'];
  expect(conquestNumbers({ ...state, decks: ['words'], total: 0, conquered: 0, generators: done }, words), 'each question counts').toEqual({ total: 14, conquered: 3 });
});

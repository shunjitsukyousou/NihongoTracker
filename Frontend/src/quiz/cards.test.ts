import { expect, it } from 'vitest';
import { cardsText, readCards } from './cards';

const station = { question: '駅', answers: ['えき'], note: 'Station' };
const after = { question: '後', answers: ['あと', 'のち'], note: '' };

it('reads typed lines', () => {
  expect(readCards('駅, えき, Station\n\n後, あと; のち\n')).toEqual({ cards: [station, after] });
  expect(readCards('駅\tえき\tStation\r\n後\tあと;のち')).toEqual({ cards: [station, after] });
});

it('reads a CSV file of Kotoba', () => {
  const file = '\uFEFFQuestion,Answers,Comment,Instructions,Render as\n駅,えき,Station,Type the reading!,Image\n後,"あと,のち",,,Image';
  expect(readCards(file)).toEqual({ cards: [station, after] });
});

it('reads the decks of Kotoba', () => {
  const own = {
    name: 'JLPT N5 Reading Quiz',
    instructions: 'Type the reading!',
    cards: [{ question: '駅', answer: ['えき'], meaning: 'Station' }, null, { question: '後', answers: ['あと', 'のち'], comment: '' }],
  };
  expect(readCards(JSON.stringify(own))).toEqual({
    cards: [station, after],
    title: 'JLPT N5 Reading Quiz',
    instructions: 'Type the reading!',
  });
});

it('joins cards with the same question', () => {
  expect(readCards('後, あと, after\n後, のち; あと, later').cards).toEqual([
    { question: '後', answers: ['あと', 'のち'], note: 'after; later' },
  ]);
});

it('names the first line that is no card', () => {
  expect(readCards('駅, えき\n"two\nlines", x\n後')).toMatchObject({ badLine: 4 });
  expect(readCards(', えき')).toEqual({ cards: [], badLine: 1 });
  expect(readCards('[not json').badLine).toBe(1);
  expect(readCards('')).toEqual({ cards: [] });
});

it('gives the same cards back after an edit without a change', () => {
  const cards = [
    station,
    after,
    { question: 'f(2, 3)', answers: ['1,000'], note: 'He said "no", twice' },
    { question: 'two\nlines', answers: ['a, b', 'c'], note: '' },
  ];
  expect(readCards(cardsText(cards)).cards).toEqual(cards);
});

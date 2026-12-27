import { expect, it } from 'vitest';
import { cardsText, columnLabels, guessColumns, readCardFile, readCards, tableCards } from './cards';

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

const tableOf = (text: string) => {
  const file = readCardFile(text);
  if (!('table' in file)) throw new Error('This is a deck');
  return file.table;
};

it('finds the columns of a file by their names', () => {
  const table = tableOf('id,Meaning,Reading,Word\n1,Station,えき,駅\n2,,"あと,のち",後\n3,No word,x,');
  const choice = guessColumns(table);
  expect(choice).toEqual({ question: 3, answers: 2, note: 1, hasNames: true });
  expect(columnLabels(table, true)).toEqual(['id', 'Meaning', 'Reading', 'Word']);
  expect(tableCards(table, choice)).toEqual({ cards: [station, after], skipped: 1 });
  expect(tableCards(table, { ...choice, answers: 1, note: null }).cards).toEqual([
    { question: '駅', answers: ['Station'], note: '' },
  ]);
});

it('takes the columns in order without names', () => {
  const table = tableOf('駅;えき;Station\n後;"あと;のち"');
  const choice = guessColumns(table);
  expect(choice).toEqual({ question: 0, answers: 1, note: 2, hasNames: false });
  expect(columnLabels(table, false)).toEqual(['Column 1: 駅', 'Column 2: えき', 'Column 3: Station']);
  expect(tableCards(table, choice)).toEqual({ cards: [station, after], skipped: 0 });
  expect(guessColumns(tableOf('駅'))).toMatchObject({ question: 0, answers: 1, note: null });
  expect(readCardFile('[{"question":"駅","answers":["えき"],"note":"Station"}]')).toMatchObject({ deck: { cards: [station] } });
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

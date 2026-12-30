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
  expect(choice).toEqual({ question: 3, answers: 2, note: 1, image: null, audio: null, hasNames: true });
  expect(columnLabels(table, true)).toEqual(['id', 'Meaning', 'Reading', 'Word']);
  expect(tableCards(table, choice)).toEqual({ cards: [station, after], skipped: 1 });
  expect(tableCards(table, { ...choice, answers: 1, note: null }).cards).toEqual([
    { question: '駅', answers: ['Station'], note: '' },
  ]);
});

it('takes the columns in order without names', () => {
  const table = tableOf('駅;えき;Station\n後;"あと;のち"');
  const choice = guessColumns(table);
  expect(choice).toEqual({ question: 0, answers: 1, note: 2, image: null, audio: null, hasNames: false });
  expect(columnLabels(table, false)).toEqual(['Column 1: 駅', 'Column 2: えき', 'Column 3: Station']);
  expect(tableCards(table, choice)).toEqual({ cards: [station, after], skipped: 0 });
  expect(guessColumns(tableOf('駅'))).toMatchObject({ question: 0, answers: 1, note: null });
  expect(readCardFile('[{"question":"駅","answers":["えき"],"note":"Station"}]')).toMatchObject({ deck: { cards: [station] } });
});

it('puts the files of their columns on the question', () => {
  const table = tableOf('Word,Reading,Audio,Picture\n駅,えき,eki.mp3,"<img src=""eki.jpg"">"\n後,あと,,');
  const choice = guessColumns(table);
  expect(choice).toEqual({ question: 0, answers: 1, note: null, image: 3, audio: 2, hasNames: true });
  expect(tableCards(table, choice).cards.map(({ question }) => question)).toEqual(['駅 [image:eki.jpg] [sound:eki.mp3]', '後']);
});

it('reads an export of Anki, also with only audio as the question', () => {
  const three = tableOf('#separator:tab\n#html:true\n駅\tえき\t[sound:a.mp3]\n後\tあと\t[sound:b.mp3]');
  expect(guessColumns(three)).toEqual({ question: 0, answers: 1, note: null, image: null, audio: 2, hasNames: false });
  const two = tableOf('[sound:a.mp3]\tえき\n[sound:b.mp3]\tあと');
  expect(tableCards(two, guessColumns(two)).cards[0]).toEqual({ question: '[sound:a.mp3]', answers: ['えき'], note: '' });
});

it('finds a column of files with a file only in the first row', () => {
  expect(guessColumns(tableOf('駅,えき,eki.png\n後,あと,'))).toMatchObject({ note: null, image: 2 });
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
    { question: '駅 [sound:a, b.mp3]', answers: ['えき'], note: '[image:a.png]' },
  ];
  expect(readCards(cardsText(cards)).cards).toEqual(cards);
});

it('keeps the commas and semicolons of a formula', () => {
  const { cards, badLine } = readCards('Distance of $(a, b)$?, $\\sqrt{a^2 + b^2}$; $f(a, b)$, Uses $a\\;b$\nPrice $5, 2');
  expect(badLine).toBeUndefined();
  expect(cards).toEqual([
    { question: 'Distance of $(a, b)$?', answers: ['$\\sqrt{a^2 + b^2}$', '$f(a, b)$'], note: 'Uses $a\\;b$' },
    { question: 'Price $5', answers: ['2'], note: '' },
  ]);
  expect(readCards(cardsText(cards)).cards).toEqual(cards);
  const single = [{ question: 'x', answers: ['$(1, 2)$'], note: '' }, { question: 'y', answers: ['$a\\;b, c$'], note: '' }];
  expect(readCards(cardsText(single)).cards).toEqual(single);
});

const crowd = { question: '「密集」の使い方', answers: ['家が**密集**する。'], note: '1. "Dense"\n2. A, not B', options: ['家が**密集**する。', '切手を、**密集**する, a'], seconds: 45 };

it('reads the choices and the time of a card, and writes them back', () => {
  expect(readCards('駅, えき, , えき | あき, 20')).toEqual({ cards: [{ ...station, note: '', options: ['えき', 'あき'], seconds: 20 }] });
  expect(readCards('駅, えき, Station, , 20')).toEqual({ cards: [{ ...station, seconds: 20 }] });
  expect(readCards('駅, えき\n後, あと, , えき | あき')).toMatchObject({ badLine: 2 });
  expect(readCards(JSON.stringify({ cards: [crowd] })).cards).toEqual([crowd]);
  const cards = [crowd, station, { ...station, question: '前', note: '', seconds: 20 }, after];
  expect(readCards(cardsText(cards))).toEqual({ cards });
});

it('does not join cards with other choices', () => {
  const other = { ...crowd, answers: ['x'], options: ['x', 'y'] };
  expect(readCards(JSON.stringify([crowd, other])).cards).toEqual([crowd, other]);
});

it('reads the texts that cards share', () => {
  const card = { ...crowd, passage: 't1' };
  const file = JSON.stringify({ name: 'Reading', passages: { t1: 'A long text' }, cards: [card, station] });
  expect(readCards(file)).toMatchObject({ cards: [card, station], passages: { t1: 'A long text' } });
  expect(readCards(cardsText([card, { ...station, passage: 't1' }])).cards).toEqual([card, { ...station, passage: 't1' }]);
});

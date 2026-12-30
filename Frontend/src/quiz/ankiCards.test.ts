import { expect, it } from 'vitest';
import { addedText, cardsOfAnswers, plainField, tableOfNotes, toAnki } from './ankiCards';
import { guessColumns, tableCards } from './cards';

it('writes formulas with the marks of Anki', () => {
  const card = { deckId: 'd', question: 'Area $a^2$ [image:a.png]', answers: ['$$x$$', '\\$5'], note: '' };
  expect(toAnki(card)).toEqual({ deckId: 'd', question: 'Area \\(a^2\\) [image:a.png]', answers: ['\\[x\\]', '$5'], note: '' });
});

it('takes all answers from the quiz of now', async () => {
  const answer = { deckId: 'd', question: '後', answer: 'あと', note: 'After', typed: '', right: false, tries: 0, seconds: 1 };
  const deck = { cards: [{ question: '後', answers: ['あと', 'のち'], note: 'Later' }] };
  const getDeck = async (id: string) => {
    if (id !== 'd') throw new Error('gone');
    return deck;
  };
  const answers = [answer, answer, { ...answer, question: '前' }, { ...answer, deckId: 'gone' }];
  expect(await cardsOfAnswers(answers, getDeck)).toEqual([
    { deckId: 'd', question: '後', answers: ['あと', 'のち'], note: 'Later' },
    { deckId: 'd', question: '前', answers: ['あと'], note: 'After' },
    { deckId: 'gone', question: '後', answers: ['あと'], note: 'After' },
  ]);
});

it('says what happened to the cards', () => {
  const nothing = { added: 0, known: 0, failed: 0, missingFiles: 0, error: null };
  expect(addedText({ ...nothing, added: 1 })).toBe('1 card added to Anki.');
  expect(addedText({ ...nothing, known: 2 })).toBe('Anki has 2 cards already.');
  expect(addedText({ ...nothing, added: 3, failed: 1, error: 'empty', missingFiles: 1 })).toBe(
    '3 cards added to Anki. 1 card not added: empty. 1 file is not on this computer, so Anki does not have it.',
  );
});

it('reads the HTML of a field', () => {
  expect(plainField('<div><b>駅</b>&nbsp;&lt;えき&gt;</div><div>a&#39;b&#x26;c</div>')).toBe("駅 <えき>\na'b&c");
  expect(plainField('<img src="eki.jpg"><style>.a { color: red }</style>[sound:eki.mp3]')).toBe('[image:eki.jpg][sound:eki.mp3]');
  expect(plainField('\\(a &lt; b\\) &unknown;')).toBe('\\(a < b\\) &unknown;');
});

it('makes the cards of a deck', () => {
  const table = tableOfNotes({
    fields: ['Sentence', 'Word', 'Reading', 'Audio'],
    rows: [['駅に行く', '<b>駅</b>', 'えき<br>エキ', '[sound:eki.mp3]'], ['x', '後', '', '']],
  });
  const choice = guessColumns(table);
  expect(choice).toEqual({ question: 1, answers: 2, note: 0, image: null, audio: 3, hasNames: true });
  expect(tableCards(table, choice)).toEqual({
    cards: [{ question: '駅 [sound:eki.mp3]', answers: ['えき', 'エキ'], note: '駅に行く' }],
    skipped: 1,
  });
});

it('takes the text of the missed card when two texts have the same question', async () => {
  const card = { question: '主旨は何か', answers: ['A'], note: '' };
  const deck = { cards: [{ ...card, passage: 't1', variant: 'v1' }, { ...card, passage: 't2', variant: 'v2' }], passages: { t1: 'One', t2: 'Two' } };
  const answer = { deckId: 'd', question: card.question, answer: 'A', note: '', typed: '', right: false, tries: 0, seconds: 1 };
  const found = await cardsOfAnswers([{ ...answer, variant: 'v2' }, { ...answer, variant: 'v1' }], async () => deck);
  expect(found.map(({ passage }) => passage)).toEqual(['Two', 'One']);
});

it('puts the shared text and the choices in the question', async () => {
  const answer = { deckId: 'd', question: '(41)', answer: 'B. **y**', note: '', typed: '', right: false, tries: 0, seconds: 1 };
  const deck = { cards: [{ question: '(41)', answers: ['**y**'], note: '', options: ['x', '**y**'], passage: 't' }], passages: { t: 'Long **text**' } };
  const [card] = await cardsOfAnswers([answer], async () => deck);
  expect(toAnki(card)).toEqual({ deckId: 'd', question: 'Long text\n(41)\nA. x\nB. y', answers: ['B. y'], note: '' });
});

import { describe, expect, it } from 'vitest';
import type { QuizMistake } from '../../../api/quizApi';
import { splitFiles } from '../../cardFiles';
import { isCardRight, letterOf } from '../../answers';
import { buildDeckIndex, sizeText } from '../../deckTree';
import { openBankCards, pickQuestions, withAgain } from '../../questions';
import { settled, startRun } from '../../run';
import { anotherProblem, bankCards, GENERATED_DECKS, isGenerator, problemOfMistake, readMistakes } from '..';
import passages from './passages.json';
import questions from './questions.json';

/** The same order for each run of the tests. */
function seeded(seed: number) {
  let state = seed * 7919 + 1;
  return () => {
    state = (state * 48271) % 2147483647;
    return state / 2147483647;
  };
}

const saved = Object.values(questions).flat() as { id: string; q: string; options: string[]; answer: number; note: string; passage?: string; isOrdered?: boolean }[];
const decks = GENERATED_DECKS.filter(({ channel }) => channel === 'zh');
const banks = decks.filter(({ cards }) => cards);
const idOf = (name: string) => decks.find((deck) => deck.name === name)!._id;
const index = buildDeckIndex(decks);

describe('the questions of 理科中文', () => {
  it('are complete, and fit into a report', () => {
    for (const { q, options, answer, note, passage } of saved) {
      expect(q.trim() && note.trim(), q).toBeTruthy();
      expect(options.length, q).toBeGreaterThanOrEqual(4);
      expect(new Set(options).size, q).toBe(options.length);
      expect(options[answer], q).toBeDefined();
      expect(Math.max(q.length, ...options.map((option) => option.length)), q).toBeLessThanOrEqual(600);
      expect(note.length, q).toBeLessThanOrEqual(1900);
      if (passage) expect(Object.keys(passages), q).toContain(passage);
      for (const text of [q, note, ...options]) expect(splitFiles(text).text, 'a mark of a file or a formula').toBe(text);
      expect([q, note, ...options].join(), q).not.toMatch(/[$>]|\*\*\*/);
    }
    expect(Object.keys(passages).filter((name) => !saved.some(({ passage }) => passage === name))).toEqual([]);
  });

  it('name a choice in a note only by a mark, because the order changes', () => {
    for (const { note, options } of saved) {
      expect(note).not.toMatch(/第[一二三四五六]、?.?项|[前后][一二两三]项|(?<![A-Za-z])[A-F] ?项|选 ?[A-F]/);
      for (const [, list] of note.matchAll(/\{([^}]*)\}/g)) {
        expect(list).toMatch(/^[1-9](?:,[1-9])*$/);
        expect(Math.max(...list.split(',').map(Number)), note).toBeLessThanOrEqual(options.length);
      }
    }
  });

  it('are all in a quiz, and no quiz has one twice', () => {
    expect(banks.map(({ name }) => name).sort()).toEqual(Object.keys(questions).sort());
    expect(banks.every(({ _id }) => !isGenerator(_id))).toBe(true);
    for (const rows of Object.values(questions)) {
      expect(new Set(rows.map(({ id }) => id)).size).toBe(rows.length);
      expect(new Set(rows.map((row) => JSON.stringify([row.q, 'passage' in row && row.passage, [...row.options].sort()]))).size).toBe(rows.length);
    }
    const [top] = index.tops;
    expect(top.cards).toBe(saved.length);
    expect(sizeText(top)).toBe(`${saved.length} cards in 37 quizzes`);
    expect(top.generators).toEqual([]);
  });
});

describe('a quiz that keeps its questions', () => {
  it('mixes the choices, and keeps the right one and the letters of the note', () => {
    const places = [0, 0, 0, 0];
    for (let seed = 0; seed < 40; seed += 1) {
      for (const { name, _id: id } of banks) {
        const rows = questions[name as keyof typeof questions] as typeof saved;
        bankCards(id, seeded(seed)).forEach((card, at) => {
          const row = rows[at];
          expect(card).toMatchObject({ question: row.q, variant: row.id, answers: [row.options[row.answer]], generated: true });
          expect([...card.options!].sort()).toEqual([...row.options].sort());
          if (row.isOrdered) expect(card.options).toEqual(row.options);
          else if (row.options.length === 4) places[card.options!.indexOf(card.answers[0])] += 1;
          const asked = [...row.note.matchAll(/\{([\d,]+)\}/g)].map(([, list]) => list.split(',').map((place) => row.options[Number(place) - 1]).sort());
          const shown = [...card.note.matchAll(/([A-F](?:、[A-F])*) 项/g)].map(([, list]) => list.split('、').map((letter) => card.options![letter.charCodeAt(0) - 65]).sort());
          expect(shown).toEqual(asked);
          expect(card.note).not.toMatch(/[{}]/);
          const letter = letterOf(card.options!.indexOf(card.answers[0]));
          expect(isCardRight(letter.toLowerCase(), card, 'zh') && isCardRight(card.answers[0], card, 'zh'), card.question).toBe(true);
          expect(card.options!.filter((option) => isCardRight(option, card, 'zh')), card.question).toHaveLength(1);
        });
      }
    }
    const all = places.reduce((sum, count) => sum + count, 0);
    for (const count of places) expect(count / all).toBeGreaterThan(0.2);
  });

  it('gives the blanks of one text the same words in one order', () => {
    const cards = bankCards(idOf('passage-words'), seeded(4));
    const orders = new Map<string, Set<string>>();
    for (const { passage, options } of cards) orders.set(passage!, (orders.get(passage!) ?? new Set()).add(options!.join()));
    expect([...orders.values()].map(({ size }) => size)).toEqual([1, 1, 1]);
  });

  it('asks all its questions, or as many as the owner wants', () => {
    const id = idOf('antonyms');
    const cards = bankCards(id, seeded(2));
    expect(pickQuestions(cards, [], null, seeded(3))).toHaveLength(cards.length);
    expect(pickQuestions(cards, [], 4, seeded(3))).toHaveLength(4);
    expect(pickQuestions(cards, [], 4, seeded(3))[0].instructions).toBe('选出意思相反的词。');
    const mix = pickQuestions([...cards, ...bankCards(idOf('synonyms'))], [], null, seeded(3));
    expect(new Set(mix.map(({ instructions }) => instructions))).toEqual(new Set(['反义词：选出意思相反的词。', '近义词：选出意思相近的词。']));
  });

  it('asks the questions of one text one after another, also from more than one quiz', () => {
    const { banks: inReading } = index.byId.get(idOf('reading'))!;
    const run = pickQuestions(inReading.flatMap((id) => bankCards(id)), [], null, seeded(5));
    const texts = run.map(({ passage }) => passage).filter((text, at, all) => text !== all[at - 1]);
    expect(new Set(texts).size).toBe(texts.length);
  });

  it('brings a missed question back, and leaves out one that is gone', () => {
    const deckId = idOf('radicals');
    const mistake = { deckId, deckTitle: null, generated: true, question: 'q', answers: ['x'], note: '', missed: 1, lastMissedAt: '' };
    const list: QuizMistake[] = [{ ...mistake, variant: 'n03' }, { ...mistake, variant: 'gone' }, mistake];
    expect(readMistakes(list)).toEqual([{ ...mistake, variant: 'n03', deckTitle: '偏旁与字义' }]);
    expect(problemOfMistake({ deckId, variant: 'n03' })).toMatchObject({ variant: 'n03', answers: ['烧'] });
    expect(problemOfMistake({ deckId, variant: 'gone' })).toBeNull();
  });

  it('leaves the conquered questions out of a conquest', () => {
    const [first, second] = ['radicals', 'char-sense'].map(idOf);
    const all = openBankCards([first, second], []);
    const open = openBankCards([first, second], [`${first}:n01`, `${second}:n02`, second]);
    expect(open).toHaveLength(all.length - 2);
    expect(open.some(({ deckId, variant }) => deckId === first && variant === 'n01')).toBe(false);
  });

  it('gives another question of the kind for !again, as long as there is one', () => {
    const id = idOf('radicals');
    const cards = bankCards(id, seeded(1));
    const run = settled(startRun({ id: 'r', channel: 'zh', title: 'R', rule: 'zh', cards: cards.slice(0, -1) }, 0), 'skipped', 10);
    expect(withAgain(run)!.cards[2].variant).toBe(cards[cards.length - 1].variant);
    expect(anotherProblem(id, cards.map(({ variant }) => variant!))).not.toBeNull();
  });
});

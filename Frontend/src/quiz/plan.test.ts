import { describe, expect, it } from 'vitest';
import type { QuizReview } from '../api/quizApi';
import { buildDeckIndex } from './deckTree';
import { GENERATED_DECKS, idOf } from './generators';
import { EXAM_CHANNELS, examQuizzes } from './mockPaper';
import { FIRST_PLAN, nextMock, nextNew, partOn, planErrors, planStatus } from './plan';
import { newQuestions, withMissed } from './questions';
import { settled, startRun } from './run';

const MATH = '57e000000000010000000000';
const review = (deckId: string, knownOn: string | null): QuizReview => ({ deckId, channel: MATH, step: 'learned', questions: 1, dueOn: null, knownOn });
const quizzes = Array.from({ length: 100 }, (_, place) => `q${place}`);
const status = (today: string, known: [string, string][], mocks: string[] = [], weekStart = today) =>
  planStatus({ plan: FIRST_PLAN, weekStart, mocks: mocks.map((day) => ({ channel: MATH, day })) }, FIRST_PLAN, quizzes, known.map(([id, day]) => review(id, day)), today);

it('knows the part of each day', () => {
  expect(['2027-03-31', '2027-04-01', '2027-06-26'].map((day) => partOn(FIRST_PLAN, day)?.part)).toEqual(['new', 'review', 'exam']);
  expect(partOn(FIRST_PLAN, '2027-06-27')).toBeNull();
  expect(status('2027-06-27', [])).toBeNull();
});

it('checks the order of the days', () => {
  expect(planErrors(FIRST_PLAN)).toEqual({});
  expect(Object.keys(planErrors({ ...FIRST_PLAN, reviewUntil: FIRST_PLAN.newUntil }))).toEqual(['reviewUntil']);
  expect(Object.keys(planErrors({ ...FIRST_PLAN, newUntil: '' }))).toEqual(['newUntil']);
});

describe('the status', () => {
  it('compares the pace with what is left', () => {
    expect(status('2027-03-22', [])).toMatchObject({ daysToExam: 96, left: 100, neededPerDay: 10, pace: 0, isOnTrack: null });
    // 20 quizzes in 2 days, and an older practice of another topic does not count.
    const fast = quizzes.slice(0, 20).map((id, place): [string, string] => [id, place < 10 ? '2027-03-21' : '2027-03-22']);
    expect(status('2027-03-22', [...fast, ['other', '2027-01-01']])).toMatchObject({ left: 80, neededPerDay: 8, pace: 10, isOnTrack: true });
    expect(status('2027-03-22', [['q0', '2027-01-01'], ['q1', '2027-03-20']])).toMatchObject({ pace: 1 / 14, isOnTrack: false });
  });

  it('counts the mock exams of the week', () => {
    const all = quizzes.map((id): [string, string] => [id, '2027-02-01']);
    expect(status('2027-06-09', all, ['2027-06-08', '2027-06-01'], '2027-06-07')).toMatchObject({ part: 'exam', mocks: { done: 1, goal: 2 }, isOnTrack: true });
    expect(status('2027-06-13', all, [], '2027-06-07')?.isOnTrack).toBe(false);
    expect(status('2027-04-05', all)?.isOnTrack).toBe(true);
    expect(status('2027-04-05', [])?.isOnTrack).toBe(false);
  });
});

it('offers the subject whose mock exam is the longest ago', () => {
  const mocks = [{ channel: 'a', day: '2027-04-09' }, { channel: 'b', day: '2027-04-02' }, { channel: 'a', day: '2027-03-01' }];
  expect(nextMock(['a', 'b'], mocks)).toBe('b');
  expect(nextMock(['a', 'b', 'c'], mocks)).toBe('c');
});

describe('the new quizzes', () => {
  const index = buildDeckIndex(GENERATED_DECKS.filter(({ channel }) => channel === MATH));

  it('have only the topics of the exam, and the worth of a quiz decides the order', () => {
    for (const channel of EXAM_CHANNELS) {
      const ids = examQuizzes(channel, buildDeckIndex(GENERATED_DECKS.filter((deck) => deck.channel === channel)));
      expect(ids.length).toBeGreaterThan(30);
      expect(new Set(ids).size).toBe(ids.length);
    }
    const ids = examQuizzes(MATH, index);
    expect(ids[0]).toBe(idOf(MATH, 'point-quadrant'));
    expect(ids).not.toContain(idOf(MATH, 'fraction-add'));
    expect(nextNew(ids, [review(ids[0], '2027-01-01'), review(ids[1], null)])[0]).toBe(ids[1]);
  });

  it('ask each quiz 3 times, and again after a miss', () => {
    const ids = examQuizzes(MATH, index).slice(0, 2);
    const cards = newQuestions(ids);
    expect(cards.map(({ deckId }) => deckId)).toEqual([ids[0], ids[0], ids[0], ids[1], ids[1], ids[1]]);
    const run = startRun({ id: 'r', channel: MATH, title: 'New', rule: 'stem', mode: 'learn', cards }, 0);
    expect(withMissed(settled(run, 'skipped', 1)).cards.filter(({ deckId }) => deckId === ids[0])).toHaveLength(4);
  });
});

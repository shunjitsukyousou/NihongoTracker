import { describe, expect, it } from 'vitest';
import type { QuizReview } from '../api/quizApi';
import { buildDeckIndex } from './deckTree';
import { GENERATED_DECKS, idOf, isGenerator } from './generators';
import { reviewQuestions, withMissed } from './questions';
import { dueQuizzes, reviewText } from './reviews';
import { answered, settled, startRun, type QuizRun } from './run';

const MATH = '57e000000000010000000000';
const [square, circle] = ['minus-square', 'circle-radius'].map((name) => idOf(MATH, name));
const review = (deckId: string, step: QuizReview['step'], questions: number, dueOn: string | null): QuizReview => ({ deckId, channel: MATH, step, questions, dueOn, knownOn: null });

describe('the questions of a review', () => {
  const due = [review(square, 'check', 2, '2026-12-01'), review(circle, 'learned', 1, '2026-12-02')];
  const start = (): QuizRun =>
    startRun({ id: 'r', channel: MATH, title: 'Review', rule: 'stem', mode: 'review', cards: reviewQuestions([due[0]], null) }, 0);
  const of = (cards: { deckId: string }[], id: string) => cards.filter(({ deckId }) => deckId === id).length;

  it('asks each quiz as often as its step needs, without its title', () => {
    const cards = reviewQuestions(due, null);
    expect([of(cards, square), of(cards, circle)]).toEqual([2, 1]);
    for (const { instructions } of cards) expect(instructions).not.toContain('：');
    expect(of(reviewQuestions(due, 1), circle)).toBe(0);
  });

  it('asks a missed quiz until it can have 3 right answers in a row', () => {
    const missed = withMissed(settled(start(), 'timeout', 1));
    expect(missed.cards).toHaveLength(4);
    const again = withMissed(settled(missed, 'skipped', 2));
    expect(again.cards).toHaveLength(5);
    // The third miss ends it for this review.
    expect(withMissed(settled(again, 'skipped', 3)).cards).toHaveLength(5);
  });

  it('counts a right answer after a wrong one as missed', () => {
    const run = start();
    const right = answered(run, run.cards[0].answers[0], 1).run;
    expect(withMissed(right)).toBe(right);
    const late = answered(answered(run, 'x', 1).run, run.cards[0].answers[0], 2).run;
    expect(withMissed(late).cards).toHaveLength(4);
    const practice = { ...late, mode: 'practice' as const };
    expect(withMissed(practice)).toBe(practice);
  });

  it('gives other questions of a quiz that keeps them', () => {
    const bank = GENERATED_DECKS.find(({ _id, cards }) => cards > 4 && !isGenerator(_id))!;
    const cards = reviewQuestions([review(bank._id, 'again', 3, '2026-12-01')], null);
    expect(new Set(cards.map(({ variant }) => variant)).size).toBe(3);
  });
});

it('says where the owner is with a quiz', () => {
  const index = buildDeckIndex(GENERATED_DECKS.filter(({ channel }) => channel === MATH));
  const node = index.byId.get(square)!;
  const text = (state: QuizReview) => reviewText(node, new Map([[square, state]]), '2026-12-10');
  expect(reviewText(node, new Map(), '2026-12-10')).toBe('');
  expect(text(review(square, 'practice', 2, null))).toBe('2 more right in a row to finish the practice');
  expect(text(review(square, 'practice', 3, '2026-12-10'))).toBe('missed, to review');
  expect(text(review(square, 'check', 2, '2026-12-11'))).toBe('check from Dec 11, 2026');
  expect(text(review(square, 'learned', 1, '2026-12-20'))).toBe('learned, comes back Dec 20, 2026');
  expect(text(review(square, 'learned', 1, '2026-12-10'))).toBe('learned, to review');
  expect(reviewText(node.parent!, new Map([[square, review(square, 'learned', 1, '2026-12-20')]]), '2026-12-10')).toBe('1 learned');
  expect(dueQuizzes([review(square, 'check', 2, '2026-12-10'), review(circle, 'learned', 1, '2026-12-11'), review('x', 'practice', 1, null)], '2026-12-10')).toHaveLength(1);
});

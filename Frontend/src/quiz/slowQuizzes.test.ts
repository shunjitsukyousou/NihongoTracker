import { expect, it } from 'vitest';
import { slowQuizzes } from './slowQuizzes';

it('lists the quizzes that need most of their time, the slowest first', () => {
  const limits: Record<string, number> = { slow: 30, slower: 20, fast: 30, once: 30, pause: 30, even: 30 };
  const times = [
    { deckId: 'slow', seconds: [20, 25, 21] },
    { deckId: 'slower', seconds: [19, 18, 40, 5, 20] },
    { deckId: 'fast', seconds: [10, 11, 12] },
    { deckId: 'once', seconds: [29, 29] },
    { deckId: 'pause', seconds: [8, 300, 9] },
    { deckId: 'even', seconds: [10, 30, 20, 20] },
    { deckId: 'gone', seconds: [90, 90, 90] },
  ];
  expect(slowQuizzes(times, (id) => limits[id])).toEqual([
    { deckId: 'slower', seconds: 19, limit: 20 },
    { deckId: 'slow', seconds: 21, limit: 30 },
    { deckId: 'even', seconds: 20, limit: 30 },
  ]);
});

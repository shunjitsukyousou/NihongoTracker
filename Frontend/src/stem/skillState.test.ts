import { describe, expect, it } from 'vitest';
import { isKnown, stateReason } from './skillState';

const skill = (change: Partial<Parameters<typeof stateReason>[0]>) =>
  stateReason({ known: null, state: 'learning', exercises: 0, rightDays: 0, score: null, idleDays: null, doubts: 0, ...change });

describe('stateReason', () => {
  it('names only what is missing', () => {
    expect(skill({})).toBe('No exercises yet');
    expect(skill({ exercises: 4, rightDays: 1, score: 75 })).toBe(
      '4 of 5 exercises, right answers on 1 of 2 days, score 75% of 80%',
    );
    expect(skill({ exercises: 9, rightDays: 3, score: 60 })).toBe('Score 60% of 80%');
    expect(skill({ exercises: 6, rightDays: 1, score: 100 })).toBe('Right answers on 1 of 2 days');
  });

  it('explains the other states', () => {
    expect(skill({ state: 'fading', idleDays: 41 })).toBe('Last practice 41 days ago');
    expect(skill({ state: 'solid', score: 92 })).toBe('Score 92%');
    expect(skill({ state: 'not-started' })).toBeNull();
  });

  it('follows the mark of the user until wrong exercises end it', () => {
    expect(skill({ known: 'marked', state: 'solid' })).toBeNull();
    expect(skill({ known: 'covered', doubts: 3, exercises: 3 })).toBe('3 wrong exercises since you marked it as known');
    expect([isKnown({ known: 'marked', doubts: 0 }), isKnown({ known: 'marked', doubts: 3 }), isKnown()]).toEqual([true, false, false]);
  });
});

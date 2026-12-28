import { describe, expect, it } from 'vitest';
import { challengeName, isInScope } from './challenges';

describe('challenges', () => {
  it('says what to do', () => {
    expect(challengeName({ id: 'listening', metric: 'minutes', target: 210 })).toBe('Listen for 3 h 30 min');
    expect(challengeName({ id: 'chars', metric: 'chars', target: 55000 })).toBe('Read 55,000 characters');
    expect(challengeName({ id: 'exercises', metric: 'exercises', target: 1 })).toBe('Solve 1 exercise');
    expect(challengeName({ id: 'days', metric: 'days', target: 5 })).toBe('Study on 5 days');
    expect(challengeName({ id: 'language:zh', metric: 'minutes', target: 45 })).toBe('45 min of Chinese');
  });

  it('follows the chosen kind of study', () => {
    expect(['listening', 'exercises', 'days'].filter((id) => isInScope({ id }, 'languages'))).toEqual(['listening', 'days']);
    expect(['listening', 'exercises', 'days'].filter((id) => isInScope({ id }, 'stem'))).toEqual(['exercises', 'days']);
  });
});

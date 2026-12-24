import { expect, it } from 'vitest';
import type { StoryMoment } from '../types';
import { storyYears } from './storyYears';

it('groups the moments by year in their order', () => {
  const level = (day: string, reached: number): StoryMoment => ({ kind: 'level', day, level: reached });
  const [a, b, c] = [level('2024-12-31', 2), level('2025-01-01', 3), level('2025-02-01', 4)];
  expect(storyYears([a, b, c])).toEqual([
    { year: '2024', moments: [a] },
    { year: '2025', moments: [b, c] },
  ]);
  expect(storyYears([])).toEqual([]);
});

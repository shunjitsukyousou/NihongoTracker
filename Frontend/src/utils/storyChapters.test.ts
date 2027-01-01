import { expect, it } from 'vitest';
import type { StoryMoment, StoryYear } from '../types';
import { levelLabels, placeInYear, storyChapters } from './storyChapters';

const year = (number: number): StoryYear => ({
  year: number, months: Array<number>(12).fill(0), chars: 0, finished: 0, level: { start: 1, end: 1 },
});

it('puts the moments in the months of their year, without the levels', () => {
  const level: StoryMoment = { kind: 'level', day: '2024-07-02', level: 10 };
  const streak = (day: string): StoryMoment => ({ kind: 'total', total: 'streak', day, amount: 30 });
  const [a, b, c, d] = ['2024-07-01', '2024-07-31', '2024-12-31', '2025-01-01'].map(streak);
  const [first, second, empty] = storyChapters({ moments: [a, level, b, c, d], years: [year(2024), year(2025), year(2026)] });
  expect(first.groups).toEqual([{ month: '2024-07', moments: [a, b] }, { month: '2024-12', moments: [c] }]);
  expect(first.dots.map((dot) => [dot.level, Math.round(dot.at)])).toEqual([[10, 50]]);
  expect(second.groups).toEqual([{ month: '2025-01', moments: [d] }]);
  expect(empty.groups).toEqual([]);
});

it('places a day in its year', () => {
  expect(placeInYear('2024-01-01')).toBeCloseTo(0.14, 1);
  expect(placeInYear('2025-12-31')).toBeCloseTo(99.9, 1);
});

it('joins only the labels that are too close', () => {
  const dots = [{ level: 5, at: 20 }, { level: 10, at: 24 }, { level: 20, at: 60 }, { level: 30, at: 70 }];
  expect(levelLabels(dots)).toEqual([
    { levels: [5, 10], at: 22 },
    { levels: [20], at: 60 },
    { levels: [30], at: 70 },
  ]);
  expect(levelLabels([])).toEqual([]);
});

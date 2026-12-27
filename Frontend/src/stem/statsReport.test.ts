import { expect, it } from 'vitest';
import { rankSubjects, yearSums } from './statsReport';
import type { StatsDay, StemStats } from './types';

const day = (subjects: Record<string, number>, subjectXp: Record<string, number>) => ({ subjects, subjectXp });
const topic = (_id: string, exercises: number, right: number, reviews: number) => ({ _id, exercises, right, reviews });
const stats = {
  totals: { minutes: 100, xp: 20, exercises: 5, reviews: 1 },
  days: [day({ math: 20, physics: 50 }, { math: 20 }), day({ math: 10, old: 20 }, {})],
  topics: [topic('math', 4, 3, 1), topic('physics', 2, 0, 0), topic('algebra', 4, 3, 1)],
} as unknown as StemStats;
const rank = (metric: Parameters<typeof rankSubjects>[1]) => rankSubjects(stats, metric, ['math', 'physics']);

it('ranks the subjects by the parts of the days for time and XP', () => {
  expect(rank('time')).toEqual([
    { id: 'physics', value: 50, note: '50%' },
    { id: 'math', value: 30, note: '30%' },
  ]);
  expect(rank('xp')).toEqual([{ id: 'math', value: 20, note: '100%' }]);
});

it('shows the right first tries for exercises, and only the number for reviews', () => {
  expect(rank('exercises')).toEqual([
    { id: 'math', value: 4, note: '75% right' },
    { id: 'physics', value: 2, note: '0% right' },
  ]);
  expect(rank('reviews')).toEqual([{ id: 'math', value: 1, note: '' }]);
});

it('adds the days of each year', () => {
  const days = [
    { day: '2025-12-31', minutes: 30, exercises: 4, right: 1 },
    { day: '2026-01-01', minutes: 20, exercises: 2, right: 2 },
    { day: '2026-05-01', minutes: 5, exercises: 0, right: 0 },
  ] as StatsDay[];
  expect(yearSums(days)).toEqual([
    { year: 2026, minutes: 25, exercises: 2, right: 2 },
    { year: 2025, minutes: 30, exercises: 4, right: 1 },
  ]);
});

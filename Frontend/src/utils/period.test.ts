import { expect, it } from 'vitest';
import { completeRange, chartBuckets, periodRange, sideMinutes } from './period';

it('gives the days of a period', () => {
  // Tuesday, December 22, 2026.
  const of = (name: 'today' | 'week' | 'month' | 'year' | 'total', first = 1) => periodRange(name, '2026-12-22', first).from;
  expect([of('today'), of('week'), of('week', 0), of('month'), of('year'), of('total')]).toEqual([
    '2026-12-22', '2026-12-21', '2026-12-20', '2026-12-01', '2026-01-01', undefined,
  ]);
});

it('shows days for a short range, and months for a long one', () => {
  const short = chartBuckets('2026-02-27', '2026-03-02');
  expect(short.buckets.map(({ label }) => label)).toEqual(['Feb 27', 'Feb 28', 'Mar 1', 'Mar 2']);
  const long = chartBuckets('2025-11-20', '2026-02-03');
  expect(long.buckets.map(({ key }) => key)).toEqual(['2025-11', '2025-12', '2026-01', '2026-02']);
  expect(long.buckets[1].label).toBe('Dec 2025');
  expect(long.keyOf('2026-01-31')).toBe('2026-01');
});

it('adds the minutes of both sides', () => {
  const days = [
    { day: '2026-12-20', languages: { minutes: 10, chars: 0, xp: 0 } },
    { day: '2026-12-21', languages: { minutes: 20, chars: 0, xp: 0 }, stem: { minutes: 45, reviewMinutes: 0, reviews: 0, reviewsRight: 0 } },
  ];
  expect(sideMinutes(days, { from: '2026-12-21' })).toEqual({ languages: 20, stem: 45, both: 65 });
  expect(sideMinutes(days, {}).both).toBe(75);
});

it('leaves out a day that is not complete', () => {
  expect(completeRange({ from: '2026-1', to: '2026-12-22' })).toEqual({ from: undefined, to: '2026-12-22' });
  expect(completeRange({ from: '2026-02-30' })).toEqual({ from: undefined, to: undefined });
});

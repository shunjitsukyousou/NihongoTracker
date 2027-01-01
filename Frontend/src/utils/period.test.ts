import { describe, expect, it } from 'vitest';
import { chartBuckets, completeRange, countDays, periodRange, previousRange, rangeText, sideMinutes, wholePeriod } from './period';

it('gives the days of a period', () => {
  // Tuesday, December 22, 2026.
  const of = (name: 'today' | 'week' | 'month' | 'year' | 'total', first = 1) => periodRange(name, '2026-12-22', first).from;
  expect([of('today'), of('week'), of('week', 0), of('month'), of('year'), of('total')]).toEqual([
    '2026-12-22', '2026-12-21', '2026-12-20', '2026-12-01', '2026-01-01', undefined,
  ]);
});

it('gives the same whole period on each of its days', () => {
  const of = (name: 'today' | 'week' | 'month' | 'year' | 'total', today = '2028-02-09') => wholePeriod(name, today, 1);
  expect(of('week')).toEqual({ from: '2028-02-07', to: '2028-02-13' });
  expect(of('week', '2028-02-13')).toEqual(of('week'));
  expect(of('month')).toEqual({ from: '2028-02-01', to: '2028-02-29' });
  expect(of('month', '2028-02-29')).toEqual(of('month'));
  expect(of('year')).toEqual({ from: '2028-01-01', to: '2028-12-31' });
  expect([of('today'), of('total')]).toEqual([{ from: '2028-02-09', to: '2028-02-09' }, {}]);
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
    { day: '2026-12-20', languages: { minutes: 10, episodes: 0, pages: 0, chars: 0, xp: 0 } },
    { day: '2026-12-21', languages: { minutes: 20, episodes: 0, pages: 0, chars: 0, xp: 0 }, stem: { minutes: 45, reviewMinutes: 0, reviews: 0, reviewsRight: 0, exercises: 0, right: 0, pages: 0, videos: 0, lectures: 0 } },
  ];
  expect(sideMinutes(days, { from: '2026-12-21' })).toEqual({ languages: 20, stem: 45, both: 65 });
  expect(sideMinutes(days, {}).both).toBe(75);
});

it('leaves out a day that is not complete', () => {
  expect(completeRange({ from: '2026-1', to: '2026-12-22' })).toEqual({ from: undefined, to: '2026-12-22' });
  expect(completeRange({ from: '2026-02-30' })).toEqual({ from: undefined, to: undefined });
});

describe('previousRange', () => {
  it.each([
    ['week', '2026-12-21', '2026-12-24', '2026-12-14', '2026-12-17'],
    ['month', '2026-12-01', '2026-12-24', '2026-11-01', '2026-11-24'],
    ['month', '2026-03-01', '2026-03-31', '2026-02-01', '2026-02-28'],
    ['month', '2026-01-01', '2026-01-05', '2025-12-01', '2025-12-05'],
    ['year', '2028-01-01', '2028-02-29', '2027-01-01', '2027-02-28'],
  ] as const)('gives the same days of the %s before', (period, from, to, before, until) => {
    expect(previousRange(period, { from, to })).toEqual({ from: before, to: until });
  });

  it('has nothing to compare for other periods', () => {
    expect(previousRange('total', {})).toBeNull();
    expect(previousRange('custom', { from: '2026-12-01', to: '2026-12-02' })).toBeNull();
  });
});

it('counts the days with the first and the last one', () => {
  expect(countDays('2026-12-24', '2026-12-24')).toBe(1);
  expect(countDays('2026-02-27', '2026-03-01')).toBe(3);
  expect(countDays('2026-12-02', '2026-12-01')).toBe(0);
});

it('names the days of a range', () => {
  const today = '2026-12-27';
  expect([{ from: '2026-01-01', to: today }, { from: today }, { from: '2026-12-01' }, { to: '2026-03-05' }, {}].map((range) => rangeText(range, today))).toEqual([
    'Jan 1, 2026 to Dec 27, 2026',
    'Dec 27, 2026',
    'Dec 1, 2026 to Dec 27, 2026',
    'Until Mar 5, 2026',
    'All time until Dec 27, 2026',
  ]);
});

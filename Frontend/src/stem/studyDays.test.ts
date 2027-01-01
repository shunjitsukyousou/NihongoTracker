import { describe, expect, it } from 'vitest';
import { dayMoments, dayRange, studyNumbers, weekRange } from './studyDays';
import type { StemLog } from './types';

const rule = { timezone: 'America/Sao_Paulo', dayStartHour: 4, weekStartsOn: 1 as const };
const log = (date: string, minutes: number | null, results: string[] = []) =>
  ({ date, minutes, exercises: results.map((result) => ({ result })) }) as StemLog;

describe('weekRange', () => {
  it('starts on the first day of the week at the start hour of the day', () => {
    // Tuesday, December 22, 2026.
    expect(weekRange(new Date('2026-12-22T15:00:00Z'), rule)).toEqual({
      from: '2026-12-21T07:00:00.000Z', to: '2026-12-28T07:00:00.000Z',
    });
    expect(weekRange(new Date('2026-12-22T15:00:00Z'), { ...rule, weekStartsOn: 0 }).from).toBe('2026-12-20T07:00:00.000Z');
  });

  it('keeps the night in the week before', () => {
    // Monday at 03:00 is still Sunday.
    expect(weekRange(new Date('2026-12-21T06:00:00Z'), rule).from).toBe('2026-12-14T07:00:00.000Z');
  });
});

it('adds the numbers of today and of the week', () => {
  const logs = [
    log('2026-12-22T14:00:00Z', 60, ['right', 'wrong']),
    // Tuesday at 03:30 counts for Monday.
    log('2026-12-22T06:30:00Z', 25, ['right']),
    log('2026-12-22T08:00:00Z', null, ['wrong']),
  ];
  const review = (day: string) => ({ day, stem: { minutes: 9, reviewMinutes: 5, reviews: 2, reviewsRight: 1, exercises: 0, right: 0, pages: 0, videos: 0, lectures: 0 } });
  const days = ['2026-12-20', '2026-12-21', '2026-12-22'].map(review);
  const numbers = studyNumbers(logs, days, new Date('2026-12-22T15:00:00Z'), rule);
  expect(numbers.today).toEqual({ minutes: 65, exercises: 5, right: 2 });
  expect(numbers.week).toEqual({ minutes: 95, exercises: 8, right: 4 });
});

it('starts a day at the start hour', () => {
  expect(dayMoments('2025-12-24', rule)).toEqual({ from: '2025-12-24T07:00:00.000Z', to: '2025-12-25T07:00:00.000Z' });
});

it('includes the whole last day of a range', () => {
  expect(dayRange('2026-12-31', '2026-12-31', rule)).toEqual({
    from: '2026-12-31T07:00:00.000Z', to: '2027-01-01T07:00:00.000Z',
  });
  expect(dayRange('', '', rule)).toEqual({});
});

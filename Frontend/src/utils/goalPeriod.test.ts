import { expect, it } from 'vitest';
import { goalPeriodFromPreset, nextNewYear } from './goalPeriod';

it('gives the full year in the time zone of the owner', () => {
  const newYear = new Date('2027-01-01T01:00:00Z');
  expect(goalPeriodFromPreset('thisYear', 'America/Sao_Paulo', 1, 7, newYear)).toEqual({ startDate: '2026-01-01', targetDate: '2026-12-31' });
  expect(goalPeriodFromPreset('thisYear', 'UTC', 1, 7, newYear)).toEqual({ startDate: '2027-01-01', targetDate: '2027-12-31' });
});

it('offers the next New Year in the time zone of the owner', () => {
  const newYear = new Date('2026-12-31T16:00:00Z');
  expect(nextNewYear(newYear, 'America/Sao_Paulo')).toBe('2027-01-01');
  expect(nextNewYear(newYear, 'Asia/Tokyo')).toBe('2028-01-01');
});

it('starts the week on the day that the owner chose', () => {
  const [tuesday, sunday] = [new Date('2026-12-29T12:00:00Z'), new Date('2026-12-27T12:00:00Z')];
  expect(goalPeriodFromPreset('thisWeek', 'UTC', 1, 7, tuesday)).toEqual({ startDate: '2026-12-28', targetDate: '2027-01-03' });
  expect(goalPeriodFromPreset('thisWeek', 'UTC', 0, 7, tuesday)).toEqual({ startDate: '2026-12-27', targetDate: '2027-01-02' });
  expect(goalPeriodFromPreset('thisWeek', 'UTC', 1, 7, sunday)).toEqual({ startDate: '2026-12-21', targetDate: '2026-12-27' });
});

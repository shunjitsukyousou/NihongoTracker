import { expect, it } from 'vitest';
import { goalPeriodFromPreset } from './goalPeriod';

it('gives the full year in the time zone of the owner', () => {
  const newYear = new Date('2027-01-01T01:00:00Z');
  expect(goalPeriodFromPreset('thisYear', 'America/Sao_Paulo', 7, newYear)).toEqual({ startDate: '2026-01-01', targetDate: '2026-12-31' });
  expect(goalPeriodFromPreset('thisYear', 'UTC', 7, newYear)).toEqual({ startDate: '2027-01-01', targetDate: '2027-12-31' });
});

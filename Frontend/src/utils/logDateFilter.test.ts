import { expect, it } from 'vitest';
import { logDateRange, type LogDateFilter } from './logDateFilter';

const rule = { today: '2026-12-30', zone: { timezone: 'America/Sao_Paulo', dayStartHour: 4 }, weekStartsOn: 0 };
const of = (filter: LogDateFilter, custom = {}, own = rule) => {
  const range = logDateRange(filter, custom, own);
  return range && [range.startDate.toISOString(), range.endDate.toISOString()];
};

it('starts each day at the start hour of the user', () => {
  expect(of('today')).toEqual(['2026-12-30T07:00:00.000Z', '2026-12-31T06:59:59.999Z']);
  expect(of('week')).toEqual(['2026-12-27T07:00:00.000Z', '2027-01-03T06:59:59.999Z']);
  expect(of('month')).toEqual(['2026-12-01T07:00:00.000Z', '2027-01-01T06:59:59.999Z']);
  expect(of('year')).toEqual(['2026-01-01T07:00:00.000Z', '2027-01-01T06:59:59.999Z']);
  expect(of('all')).toBeNull();
});

it('uses the time zone of the user and not the one of the browser', () => {
  const tokyo = { ...rule, zone: { timezone: 'Asia/Tokyo', dayStartHour: 0 } };
  expect(of('today', {}, tokyo)).toEqual(['2026-12-29T15:00:00.000Z', '2026-12-30T14:59:59.999Z']);
});

it('includes both chosen days', () => {
  const custom = { start: new Date(2026, 11, 24), end: new Date(2026, 11, 25) };
  expect(of('custom', custom)).toEqual(['2026-12-24T07:00:00.000Z', '2026-12-26T06:59:59.999Z']);
  expect(of('custom', { start: custom.start })).toBeNull();
});

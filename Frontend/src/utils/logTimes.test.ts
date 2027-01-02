import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { momentOfLog, momentOfMove, momentText, placeInTime } from './logTimes';

const zone = { timezone: 'America/Sao_Paulo', dayStartHour: 4 };
const now = new Date('2026-03-10T15:00:00.000Z');
/** A session on March 9 that ends after midnight, in the time of the user. */
const night = { startedAt: '2026-03-10T01:00:00.000Z', endedAt: '2026-03-10T04:30:00.000Z' };

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(now);
});
afterEach(() => vi.useRealTimers());

test('a log of now has the moment of the save and the measured times', () => {
  expect(momentOfLog(undefined, zone)).toEqual({ date: now });
  expect(momentOfLog(undefined, zone, night)).toEqual({ date: now, ...night });
  expect(momentOfLog(new Date(2026, 2, 10), zone, night)).toEqual({ date: now, ...night });
});

test('a chosen day has no real time', () => {
  const noon = new Date('2026-03-05T15:00:00.000Z');
  expect(momentOfLog(new Date(2026, 2, 5), zone)).toEqual({ date: noon, dayOnly: true });
  expect(momentOfLog(new Date(2026, 2, 5), zone, night)).toEqual({ date: noon, dayOnly: true });
});

test('the day of the session keeps its times', () => {
  expect(momentOfLog(new Date(2026, 2, 9), zone, night)).toEqual({ date: new Date(night.startedAt), ...night });
  const early = { startedAt: '2026-03-09T06:00:00.000Z' };
  expect(momentOfLog(new Date(2026, 2, 8), zone, early)).toEqual({ date: new Date(early.startedAt), ...early });
});

test('a saved log that moves to today gets no real time', () => {
  expect(momentOfMove(new Date(2026, 2, 10), zone)).toEqual({ date: now, dayOnly: true });
});

test('a day picked after midnight is the day that the log counts for', () => {
  // 01:00 on March 10, and the day starts at 04:00.
  const atNight = new Date('2026-03-10T04:00:00.000Z');
  vi.setSystemTime(atNight);
  const noon = new Date('2026-03-10T15:00:00.000Z');
  expect(momentOfLog(new Date(2026, 2, 10), zone)).toEqual({ date: noon, dayOnly: true });
  expect(momentOfMove(new Date(2026, 2, 10), zone)).toEqual({ date: noon, dayOnly: true });
  expect(momentOfLog(new Date(2026, 2, 9), zone, night)).toEqual({ date: atNight, ...night });
  expect(momentOfLog(new Date(2026, 2, 8), zone)).toEqual({ date: new Date('2026-03-08T15:00:00.000Z'), dayOnly: true });
});

test('a timer of an older version has no end', () => {
  expect(momentText(undefined)).toBeUndefined();
  expect(momentText(now.getTime())).toBe(now.toISOString());
});

test('a log with an unknown date is older than each dated one', () => {
  const [old, unknown] = [{ date: '2020-01-01T12:00:00Z' }, { date: now, unknownDate: true }];
  expect([unknown, old].sort((a, b) => placeInTime(b) - placeInTime(a))).toEqual([old, unknown]);
});

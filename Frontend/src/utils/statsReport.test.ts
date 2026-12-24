import { describe, expect, it } from 'vitest';
import {
  loggedDays,
  previousRange,
  rankTypes,
  readingSpeed,
  speedByDifficulty,
  sumByKey,
  summarize,
  type TypeStats,
} from './statsReport';

type Log = { day: string; minutes?: number; chars?: number; unknownDate?: boolean };
const stats = (type: string, logs: Log[], fields: Partial<TypeStats> = {}) => {
  const sum = (field: 'minutes' | 'chars') => logs.reduce((all, log) => all + (log[field] ?? 0), 0);
  return {
    type, count: logs.length, totalXp: 0, totalTimeMinutes: sum('minutes'), totalTimeHours: sum('minutes') / 60,
    totalChars: sum('chars'), totalPages: 0, totalEpisodes: 0, untrackedCount: 0,
    dates: logs.map(({ day, minutes = 0, chars = 0, unknownDate }) => ({
      date: new Date(day), xp: 0, minutes, chars, unknownDate, localDate: { dayKey: day },
    })),
    ...fields,
  } as TypeStats;
};
const vn = stats('vn', [
  { day: '2026-12-01', minutes: 60, chars: 9000 },
  { day: '2026-12-03', minutes: 30, chars: 6000 },
  { day: '2020-01-01', minutes: 30, unknownDate: true },
]);
const anime = stats('anime', [{ day: '2026-12-03', minutes: 40 }]);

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

describe('the parts of the report', () => {
  it('ranks the types and leaves out the empty ones', () => {
    expect(rankTypes([anime, vn, stats('book', [])], 'time')).toEqual([
      { type: 'vn', value: 120, part: 0.75 },
      { type: 'anime', value: 40, part: 0.25 },
    ]);
  });

  it('shows only logs with a known date in the chart', () => {
    expect([...sumByKey(vn, 'chars', (day) => day.slice(0, 7))]).toEqual([['2026-12', 15000]]);
    expect(loggedDays([vn, anime])).toEqual({ from: '2026-12-01', to: '2026-12-03' });
  });

  it('counts the average for all days or for days with immersion', () => {
    const known = stats('vn', [{ day: '2026-12-01', minutes: 60, chars: 9000 }, { day: '2026-12-03', minutes: 20, chars: 1000 }]);
    expect(summarize([known, anime], 4, false)).toMatchObject({
      reading: 80, listening: 40, immersedDays: 2, averageMinutes: 30, averageChars: 2500,
    });
    expect(summarize([known, anime], 4, true)).toMatchObject({ averageMinutes: 60, averageChars: 5000 });
    expect(summarize([], 4, true)).toMatchObject({ averageMinutes: 0, averageChars: 0 });
  });

  it('weighs the reading speed by time', () => {
    const log = (time: number, chars?: number) => ({ date: new Date(), type: 'vn', time, chars });
    expect(readingSpeed([log(60, 10000), log(30, 2000), log(600)])).toBe(8000);
    expect(readingSpeed([log(60)])).toBeNull();
  });

  it('puts the speeds in the levels of Jiten', () => {
    const point = (difficulty: number, charsPerHour: number) => ({ date: new Date(), type: 'vn', mediaId: '1', mediaTitle: '', difficulty, charsPerHour });
    expect(speedByDifficulty([point(0, 100), point(100, 40), point(85, 60)])).toEqual([
      { label: '0 to 1', logs: 1, speed: 100 },
      { label: '4 to 5', logs: 2, speed: 50 },
    ]);
  });
});

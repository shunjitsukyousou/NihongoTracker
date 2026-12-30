import { describe, expect, it } from 'vitest';
import type { ILog } from '../types';
import { bucketSums, runningTotal, titleBuckets, titleChart } from './titleChart';

const rule = { timezone: 'America/Sao_Paulo', dayStartHour: 0, weekStartsOn: 1 as const };
const chart = (logs: Partial<ILog>[]) => titleChart(logs.map((log) => ({ type: 'vn', xp: 10, ...log }) as ILog), rule)!;

describe('titleChart', () => {
  it('puts a log on its own day, in the morning and in the evening', () => {
    // 10:00 and 22:00 on December 15 in Sao Paulo.
    const { days } = chart([{ date: '2026-12-15T13:00:00Z' }, { date: '2026-12-16T01:00:00Z' }]);
    expect(days.map(({ day, xp }) => [day, xp])).toEqual([['2026-12-15', 20]]);
  });

  it('offers only the amounts of the logs, and starts with the usual one', () => {
    const [first, second, third] = ['2026-12-01', '2026-12-02', '2026-12-03'].map((day) => `${day}T15:00:00Z`);
    const read = chart([{ date: first, time: 60, chars: 9000 }, { date: second, time: 60, chars: 8000 }]);
    expect([read.measures, read.usual]).toEqual([['chars', 'time', 'xp'], 'chars']);
    const rarely = chart([{ date: first, time: 60, chars: 9000 }, { date: second, time: 60 }, { date: third, time: 60 }]);
    expect(rarely.usual).toBe('time');
    expect(chart([{ type: 'anime', date: first, episodes: 2 }]).usual).toBe('episodes');
  });

  it('keeps the passes apart and counts the logs without a date', () => {
    const { passes, undated } = chart([
      { date: '2026-12-01T15:00:00Z', chars: 100 },
      { date: '2026-12-05T15:00:00Z', chars: 50, pass: 2 },
      { date: '2026-12-05T15:00:00Z', unknownDate: true },
    ]);
    expect(passes.map(({ pass, days }) => [pass, days.length])).toEqual([[1, 1], [2, 1]]);
    expect(undated).toBe(1);
    expect(titleChart([{ type: 'vn', date: '2026-12-05T15:00:00Z', unknownDate: true } as ILog], rule)).toBeNull();
  });
});

it('keeps the languages apart', () => {
  const day = '2026-12-01T15:00:00Z';
  const { passes } = chart([{ date: day, chars: 100 }, { date: day, chars: 50, language: 'zh' }]);
  expect(passes.map(({ pass, language, days }) => [pass, language, days[0].chars])).toEqual([[1, 'ja', 100], [1, 'zh', 50]]);
});

describe('titleBuckets', () => {
  it('uses the smallest unit that fits', () => {
    const unit = (to: string) => titleBuckets({ from: '2026-01-01', to }, rule).unit;
    expect([unit('2026-01-02'), unit('2026-03-03'), unit('2026-03-04')]).toEqual(['day', 'day', 'week']);
    expect([unit('2026-07-02'), unit('2026-07-03')]).toEqual(['week', 'month']);
  });

  it('starts a week on the day that the user chose', () => {
    const range = { from: '2026-01-01', to: '2026-04-30' };
    expect(titleBuckets(range, rule).buckets[0]).toEqual({
      key: '2025-12-29', label: 'Dec 29', name: 'Week of Dec 29, 2025', range: { from: '2025-12-29', to: '2026-01-04' },
    });
    expect(titleBuckets(range, { weekStartsOn: 0 }).buckets[0].key).toBe('2025-12-28');
  });

  it('keeps the months without a log', () => {
    const { passes } = chart([{ date: '2025-11-20T15:00:00Z', chars: 300 }, { date: '2026-07-03T15:00:00Z', chars: 200 }]);
    const parts = titleBuckets({ from: '2025-11-20', to: '2026-07-03' }, rule);
    expect(bucketSums(passes[0].days, 'chars', parts)).toEqual([300, 0, 0, 0, 0, 0, 0, 0, 200]);
    expect(parts.buckets[3].range).toEqual({ from: '2026-02-01', to: '2026-02-28' });
  });
});

it('adds the days of each pass from its first to its last day', () => {
  const { passes } = chart([
    { date: '2026-12-02T15:00:00Z', time: 30 },
    { date: '2026-12-04T15:00:00Z', time: 60 },
  ]);
  expect(runningTotal(passes[0].days, 'time', { from: '2026-12-01', to: '2026-12-05' })).toEqual([null, 0.5, 0.5, 1.5, null]);
});

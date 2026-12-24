import type { IUserStats } from '../types';
import { formatDateValue, parseDateValue } from './dateInput';
import { READING_TYPES } from './logTypes';
import { addDays } from '../stem/studyDays';
import type { DayRange, PeriodName } from './period';

export type StatsMetric = 'time' | 'xp' | 'logs' | 'chars';
export type TypeStats = IUserStats['statsByType'][number];

export const STATS_TYPES = [
  'vn',
  'manga',
  'light-novel',
  'reading',
  'book',
  'game',
  'video',
  'audio',
  'anime',
  'tv show',
  'movie',
  'other',
] as const;

const isReading = (type: string) => (READING_TYPES as readonly string[]).includes(type);

/** The time is in minutes. */
const TOTALS: Record<StatsMetric, (stats: TypeStats) => number> = {
  time: (stats) => stats.totalTimeMinutes,
  xp: (stats) => stats.totalXp,
  logs: (stats) => stats.count,
  chars: (stats) => stats.totalChars,
};

const OF_LOG: Record<StatsMetric, (log: TypeStats['dates'][number]) => number> = {
  time: (log) => log.minutes,
  xp: (log) => log.xp,
  logs: () => 1,
  chars: (log) => log.chars,
};

export const metricTotal = (stats: TypeStats[], metric: StatsMetric) =>
  stats.reduce((sum, type) => sum + TOTALS[metric](type), 0);

/** The types that have the metric, the largest first. */
export function rankTypes(stats: TypeStats[], metric: StatsMetric) {
  const all = metricTotal(stats, metric);
  return stats
    .map((type) => ({ type: type.type, value: TOTALS[metric](type) }))
    .filter(({ value }) => value > 0)
    .sort((a, b) => b.value - a.value)
    .map((row) => ({ ...row, part: row.value / all }));
}

/** The sum of each key that `keyOf` gives for a day. A log without a known date has no day. */
export function sumByKey(stats: TypeStats, metric: StatsMetric, keyOf: (day: string) => string): Map<string, number> {
  const sums = new Map<string, number>();
  for (const log of stats.dates) {
    if (log.unknownDate || !log.localDate) continue;
    const key = keyOf(log.localDate.dayKey);
    sums.set(key, (sums.get(key) ?? 0) + OF_LOG[metric](log));
  }
  return sums;
}

/** The first and the last day with a log. */
export function loggedDays(stats: TypeStats[]): DayRange {
  let range: DayRange = {};
  for (const { dates } of stats)
    for (const { unknownDate, localDate } of dates) {
      if (unknownDate || !localDate) continue;
      const day = localDate.dayKey;
      range = {
        from: !range.from || day < range.from ? day : range.from,
        to: !range.to || day > range.to ? day : range.to,
      };
    }
  return range;
}

const countDays = (stats: TypeStats[]) =>
  new Set(
    stats.flatMap(({ dates }) => dates.filter((log) => log.minutes > 0 && !log.unknownDate && log.localDate).map((log) => log.localDate!.dayKey)),
  ).size;

/** The numbers of the chosen types. `dayCount` has the days of the period. */
export function summarize(stats: TypeStats[], dayCount: number, onlyImmersedDays: boolean) {
  const sum = (field: 'totalTimeMinutes' | 'totalChars' | 'totalPages' | 'totalEpisodes' | 'untrackedCount', from = stats) =>
    from.reduce((all, type) => all + type[field], 0);
  const readingStats = stats.filter(({ type }) => isReading(type));
  const reading = sum('totalTimeMinutes', readingStats);
  const chars = sum('totalChars', readingStats);
  const immersedDays = countDays(stats);
  const perDay = (value: number, days: number) => (days ? value / days : 0);
  const minutes = sum('totalTimeMinutes');
  return {
    reading,
    listening: sum('totalTimeMinutes', stats.filter(({ type }) => !isReading(type) && type !== 'other')),
    immersedDays,
    averageMinutes: perDay(minutes, onlyImmersedDays ? immersedDays : dayCount),
    averageChars: perDay(chars, onlyImmersedDays ? countDays(readingStats) : dayCount),
    chars,
    pages: sum('totalPages'),
    episodes: sum('totalEpisodes'),
    untracked: sum('untrackedCount'),
  };
}

type SpeedLog = NonNullable<IUserStats['readingSpeedData']>[number];

/** The characters per hour of all logs together. Null without characters. */
export function readingSpeed(logs: SpeedLog[]): number | null {
  const counted = logs.filter(({ chars, time }) => chars && time > 0);
  const minutes = counted.reduce((sum, { time }) => sum + time, 0);
  return minutes ? (counted.reduce((sum, { chars }) => sum + chars!, 0) * 60) / minutes : null;
}

/** The average speed in five equal parts of the Jiten difficulty, which goes from 0 to 100 percent. */
export function speedByDifficulty(points: NonNullable<IUserStats['readingSpeedByDifficultyData']>) {
  return [0, 1, 2, 3, 4]
    .map((level) => {
      const own = points.filter(({ difficulty }) => Math.min(4, Math.floor(difficulty / 20)) === level);
      const speed = own.reduce((sum, { charsPerHour }) => sum + charsPerHour, 0) / own.length;
      return { label: `${level} to ${level + 1}`, logs: own.length, speed };
    })
    .filter(({ logs }) => logs > 0);
}

/** The same days of the period before. Null when the period has none to compare with. */
export function previousRange(period: PeriodName, { from, to }: DayRange): Required<DayRange> | null {
  if (!from || !to) return null;
  if (period === 'week') return { from: addDays(from, -7), to: addDays(to, -7) };
  if (period !== 'month' && period !== 'year') return null;
  const back = (day: string) => {
    const date = parseDateValue(day)!;
    const [year, month] = period === 'year' ? [date.getFullYear() - 1, date.getMonth()] : [date.getFullYear(), date.getMonth() - 1];
    // The month before can be shorter.
    const last = new Date(year, month + 1, 0).getDate();
    return formatDateValue(new Date(year, month, Math.min(date.getDate(), last)));
  };
  return { from: back(from), to: back(to) };
}

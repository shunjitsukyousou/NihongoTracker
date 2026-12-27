import { getLocale } from './timezone';

/** Few logs or tries in an hour say little about it. */
export const MIN_HOUR_LOGS = 5;
const MIN_HOUR_MINUTES = 60;
export const MIN_HOUR_TRIES = 10;

const HOURS = Array.from({ length: 24 }, (_, hour) => hour);

/** Such as "9 PM". */
export const hourText = (hour: number) =>
  new Intl.DateTimeFormat(getLocale(), { hour: 'numeric', timeZone: 'UTC' }).format(Date.UTC(1970, 0, 1, hour));

export interface TimedLog {
  chars?: number;
  time?: number;
  /** The hours of the day with their part of the log. Empty when nobody knows the time. */
  hours?: [hour: number, part: number][];
}

/** The characters per hour in each hour of the day. Null in an hour with few logs. */
export function speedByHour(logs: TimedLog[]): (number | null)[] {
  const sums = HOURS.map(() => ({ logs: 0, chars: 0, minutes: 0 }));
  for (const { chars = 0, time = 0, hours = [] } of logs) {
    if (chars <= 0 || time <= 0) continue;
    for (const [hour, part] of hours) {
      sums[hour].logs += 1;
      sums[hour].chars += chars * part;
      sums[hour].minutes += time * part;
    }
  }
  return sums.map(({ logs: count, chars, minutes }) =>
    count >= MIN_HOUR_LOGS && minutes >= MIN_HOUR_MINUTES ? Math.round((chars * 60) / minutes) : null,
  );
}

/** The part of right answers in percent in each hour of the day. Null in an hour with few tries. */
export const rightByHour = (hours: { right: number; all: number }[]): (number | null)[] =>
  hours.map(({ right, all }) => (all >= MIN_HOUR_TRIES ? Math.round((right / all) * 100) : null));

/** The hour with the highest value. Null when fewer than two hours have one, because it would beat no other. */
export function bestHour(values: (number | null)[]): { hour: number; value: number } | null {
  const known = values.flatMap((value, hour) => (value === null ? [] : [{ hour, value }]));
  return known.length < 2 ? null : known.reduce((best, own) => (own.value > best.value ? own : best));
}

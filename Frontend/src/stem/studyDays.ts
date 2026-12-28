import { formatDateValue, parseDateValue } from '../utils/dateInput';
import { getDayKeyInTimezone, shiftByDayStart, zonedDayTimeToUtc } from '../utils/timezone';
import type { StudyDay } from '../api/studyApi';
import type { StemLog } from './types';

export interface DayRule {
  timezone: string;
  /** The local hour when a day starts. */
  dayStartHour: number;
  /** 0 for Sunday, 1 for Monday. */
  weekStartsOn: 0 | 1;
}

/** The day some days after a `YYYY-MM-DD` day. */
export function addDays(day: string, count: number): string {
  const date = parseDateValue(day)!;
  return formatDateValue(new Date(date.getFullYear(), date.getMonth(), date.getDate() + count));
}

export const dayOf = (date: Date | string, { timezone, dayStartHour }: DayRule) =>
  getDayKeyInTimezone(shiftByDayStart(date, dayStartHour), timezone);

/** The first day of the week of a day. */
export const weekStart = (today: string, { weekStartsOn }: Pick<DayRule, 'weekStartsOn'>) =>
  addDays(today, -((parseDateValue(today)!.getDay() - weekStartsOn + 7) % 7));

/** The first moment of a day, after the start hour of the days. */
function startOf(day: string, { timezone, dayStartHour }: Omit<DayRule, 'weekStartsOn'>): string {
  return zonedDayTimeToUtc(day, `${String(dayStartHour).padStart(2, '0')}:00`, timezone).toISOString();
}

/** The first moment of a day and of the next one. */
export const dayMoments = (day: string, rule: Omit<DayRule, 'weekStartsOn'>) => ({
  from: startOf(day, rule),
  to: startOf(addDays(day, 1), rule),
});

/** The first moment of this week and of the next one. */
export function weekRange(now: Date, rule: DayRule): { from: string; to: string } {
  const start = weekStart(dayOf(now, rule), rule);
  return { from: startOf(start, rule), to: startOf(addDays(start, 7), rule) };
}

export interface StudyNumbers {
  minutes: number;
  exercises: number;
  right: number;
}

function add(logs: StemLog[]): StudyNumbers {
  const rows = logs.flatMap((log) => log.exercises);
  return {
    minutes: logs.reduce((sum, log) => sum + (log.minutes ?? 0), 0),
    exercises: rows.length,
    right: rows.filter((row) => row.result === 'right').length,
  };
}

/** Adds the tries on the review screen, which have no log. */
function withReviews(numbers: StudyNumbers, days: StudyDay[]): StudyNumbers {
  const sum = (field: 'reviewMinutes' | 'reviews' | 'reviewsRight') =>
    days.reduce((total, day) => total + (day.stem?.[field] ?? 0), 0);
  return {
    minutes: numbers.minutes + sum('reviewMinutes'),
    exercises: numbers.exercises + sum('reviews'),
    right: numbers.right + sum('reviewsRight'),
  };
}

/** The numbers of today and of the week, from the logs of the week and the days of both sides. */
export function studyNumbers(logs: StemLog[], days: StudyDay[], now: Date, rule: DayRule) {
  const today = dayOf(now, rule);
  const first = weekStart(today, rule);
  return {
    today: withReviews(add(logs.filter((log) => dayOf(log.date, rule) === today)), days.filter(({ day }) => day === today)),
    week: withReviews(add(logs), days.filter(({ day }) => day >= first && day <= today)),
  };
}

/** The filter of the server for a first and a last day. An empty day has no limit. */
export function dayRange(from: string, to: string, timezone: string): { from?: string; to?: string } {
  return {
    ...(from ? { from: zonedDayTimeToUtc(from, '00:00', timezone).toISOString() } : {}),
    ...(to ? { to: zonedDayTimeToUtc(addDays(to, 1), '00:00', timezone).toISOString() } : {}),
  };
}

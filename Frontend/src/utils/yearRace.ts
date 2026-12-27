import type { StudyDay } from '../api/studyApi';
import type { StudyScope } from '../store/studyScope';
import { addDays } from '../stem/studyDays';
import { parseDateValue } from './dateInput';

/** The minutes of a day on the chosen side. */
export const scopeMinutes = ({ languages, stem }: StudyDay, scope: StudyScope) =>
  (scope === 'stem' ? 0 : (languages?.minutes ?? 0)) + (scope === 'languages' ? 0 : (stem?.minutes ?? 0));

export interface YearRace {
  /** Each day of the year, such as "Jan 1". February 29 is there when one of both years has it. */
  days: { label: string; isMonthStart: boolean }[];
  /** The running total in minutes. A day to come is null. */
  now: (number | null)[];
  /** Null without study in the last year. */
  before: number[] | null;
  total: number;
  /** The total of the last year up to the same day. */
  sameDay: number;
}

const isLeap = (year: number) => parseDateValue(`${year}-02-29`) !== undefined;

/**
 * The running totals of this year and of the last one. The same month and day are beside each other, so
 * February 29 compares with the total of February 28 in a year without it.
 */
export function yearRace(study: StudyDay[], today: string, scope: StudyScope): YearRace {
  const year = Number(today.slice(0, 4));
  const sums = { now: new Map<string, number>(), before: new Map<string, number>() };
  for (const day of study) {
    const own = day.day.startsWith(`${year}-`) ? sums.now : day.day.startsWith(`${year - 1}-`) ? sums.before : null;
    const minutes = scopeMinutes(day, scope);
    if (own && minutes > 0) own.set(day.day.slice(5), minutes);
  }
  const longYear = isLeap(year - 1) ? year - 1 : year;
  const race: YearRace = { days: [], now: [], before: sums.before.size ? [] : null, total: 0, sameDay: 0 };
  const last = today.slice(5);
  let old = 0;
  for (let date = `${longYear}-01-01`; date <= `${longYear}-12-31`; date = addDays(date, 1)) {
    const day = date.slice(5);
    old += sums.before.get(day) ?? 0;
    race.before?.push(old);
    if (day <= last) {
      race.total += sums.now.get(day) ?? 0;
      race.sameDay = old;
    }
    race.now.push(day <= last ? race.total : null);
    race.days.push({
      label: parseDateValue(date)!.toLocaleDateString('en', { month: 'short', day: 'numeric' }),
      isMonthStart: day.endsWith('-01'),
    });
  }
  return race;
}

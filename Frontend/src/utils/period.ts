import type { StudyDay } from '../api/studyApi';
import { addDays } from '../stem/studyDays';
import { formatDateValue, parseDateValue } from './dateInput';

export type PeriodName = 'today' | 'week' | 'month' | 'year' | 'total' | 'custom';

/** The first and the last day. An empty one has no limit. */
export interface DayRange {
  from?: string;
  to?: string;
}

/** A range without the days that the user did not finish to type. */
export const completeRange = ({ from, to }: DayRange): DayRange => ({
  from: parseDateValue(from) && from,
  to: parseDateValue(to) && to,
});

/** The days of a period that ends today. */
export function periodRange(name: Exclude<PeriodName, 'custom'>, today: string, weekStartsOn: number): DayRange {
  switch (name) {
    case 'today':
      return { from: today, to: today };
    case 'week':
      return { from: addDays(today, -((parseDateValue(today)!.getDay() - weekStartsOn + 7) % 7)), to: today };
    case 'month':
      return { from: `${today.slice(0, 7)}-01`, to: today };
    case 'year':
      return { from: `${today.slice(0, 4)}-01-01`, to: today };
    case 'total':
      return {};
  }
}

/**
 * The whole period of today, also the days to come. Its days stay the same for the whole period, so
 * the phone finds an answer that it saved on an earlier day.
 */
export function wholePeriod(name: Exclude<PeriodName, 'custom'>, today: string, weekStartsOn: number): DayRange {
  const { from, to } = periodRange(name, today, weekStartsOn);
  if (name === 'week') return { from, to: addDays(from!, 6) };
  const [year, month] = today.split('-').map(Number);
  if (name === 'month') return { from, to: formatDateValue(new Date(year, month, 0)) };
  if (name === 'year') return { from, to: `${today.slice(0, 4)}-12-31` };
  return { from, to };
}

export const isInRange = (day: string, { from, to }: DayRange) => (!from || day >= from) && (!to || day <= to);

/** A longer range shows months in place of days. */
const MAX_DAYS = 62;

export interface Bucket {
  key: string;
  /** Such as "Dec 21" or "Dec 2026". */
  label: string;
}

/** The parts of a chart from the first to the last day, also the empty ones. */
export function chartBuckets(from: string, to: string): { buckets: Bucket[]; keyOf: (day: string) => string } {
  const text = (key: string, options: Intl.DateTimeFormatOptions) =>
    parseDateValue(key.length === 7 ? `${key}-01` : key)!.toLocaleDateString('en', options);
  const days: string[] = [];
  for (let day = from; day <= to && days.length <= MAX_DAYS; day = addDays(day, 1)) days.push(day);
  if (days.length <= MAX_DAYS)
    return {
      buckets: days.map((key) => ({ key, label: text(key, { month: 'short', day: 'numeric' }) })),
      keyOf: (day) => day,
    };
  const buckets: Bucket[] = [];
  let [year, month] = from.split('-').map(Number);
  for (;;) {
    const key = `${year}-${String(month).padStart(2, '0')}`;
    if (key > to.slice(0, 7)) break;
    buckets.push({ key, label: text(key, { month: 'short', year: 'numeric' }) });
    [year, month] = month === 12 ? [year + 1, 1] : [year, month + 1];
  }
  return { buckets, keyOf: (day) => day.slice(0, 7) };
}

/** The minutes of each side in a range. */
export function sideMinutes(days: StudyDay[], range: DayRange) {
  const own = days.filter(({ day }) => isInRange(day, range));
  const languages = own.reduce((sum, day) => sum + (day.languages?.minutes ?? 0), 0);
  const stem = own.reduce((sum, day) => sum + (day.stem?.minutes ?? 0), 0);
  return { languages, stem, both: languages + stem };
}

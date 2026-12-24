import { getLocale } from './timezone';

/** The period of a Wrapped card: a year, or one month of it (1 to 12). */
export interface WrappedPeriod {
  year: number;
  month: number | null;
}

const named = (format: Intl.DateTimeFormatOptions, year: number, month: number) =>
  new Intl.DateTimeFormat(getLocale(), { ...format, timeZone: 'UTC' }).format(new Date(Date.UTC(year, month - 1, 1)));

/** Such as "2026" or "November 2026". */
export const periodText = ({ year, month }: WrappedPeriod) =>
  month === null ? String(year) : named({ month: 'long', year: 'numeric' }, year, month);

/** Such as "Wrapped 2026" or "Recap November 2026". */
export const periodTitle = (period: WrappedPeriod) =>
  `${period.month === null ? 'Wrapped' : 'Recap'} ${periodText(period)}`;

export const periodUnit = ({ month }: WrappedPeriod) => (month === null ? 'year' : 'month');

/** Such as "2026" or "2026-11", for the name of a file. */
export const periodKey = ({ year, month }: WrappedPeriod) =>
  month === null ? String(year) : `${year}-${String(month).padStart(2, '0')}`;

/** The months of a year that already started, with their names. `today` is a day such as "2026-11-03". */
export function startedMonths(year: number, today: string): { month: number; label: string }[] {
  const [thisYear, thisMonth] = today.split('-').map(Number);
  const count = year < thisYear ? 12 : thisMonth;
  return Array.from({ length: count }, (_, index) => ({
    month: index + 1,
    label: named({ month: 'long' }, year, index + 1),
  }));
}

/** One bar of the activity chart. */
export interface PeriodBar {
  label: string;
  /** The minutes of each part by its key. */
  parts: Record<string, number>;
}

/** The bars of a card: the twelve months of a year, or the days of a month. */
export function periodBars(period: WrappedPeriod, monthly: Record<string, number>[], daily: Record<string, number>[]): PeriodBar[] {
  if (period.month === null)
    return monthly.map((parts, index) => ({ label: named({ month: 'short' }, period.year, index + 1), parts }));
  // A label for each day does not fit on a phone.
  return daily.map((parts, index) => ({ label: index === 0 || (index + 1) % 5 === 0 ? String(index + 1) : '', parts }));
}

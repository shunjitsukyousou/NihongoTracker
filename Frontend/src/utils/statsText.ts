import { minutesText } from '../stem/labels';
import type { PeriodName } from './period';
import { getLocale } from './timezone';

/** Such as "49.5 h". Less than one hour stays in minutes. */
export const hoursText = (minutes: number) =>
  minutes < 60 ? minutesText(minutes) : `${(minutes / 60).toLocaleString(getLocale(), { maximumFractionDigits: 1 })} h`;

/** The name of the period that `previousRange` gives. */
export const PREVIOUS_NAMES: Partial<Record<PeriodName, string>> = { week: 'last week', month: 'last month', year: 'last year' };

export function changeText(now: number, before: number, than: string): string {
  const change = Math.round((now / before - 1) * 100);
  return change ? `${Math.abs(change)}% ${change > 0 ? 'more' : 'less'} than ${than}` : `Same as ${than}`;
}

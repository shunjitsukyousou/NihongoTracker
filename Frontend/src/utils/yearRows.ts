import { parseDateValue } from './dateInput';

/** Marks a year that is not complete, such as "since Mar 4" for the first one and "so far" for this one. */
export function yearNote(year: number, firstDay: string | null, today: string): string {
  if (firstDay?.startsWith(`${year}-`) && !firstDay.endsWith('-01-01'))
    return `since ${parseDateValue(firstDay)!.toLocaleDateString('en', { month: 'short', day: 'numeric' })}`;
  return today.startsWith(`${year}-`) ? 'so far' : '';
}

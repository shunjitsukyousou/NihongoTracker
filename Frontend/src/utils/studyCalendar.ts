import type { StudyDay } from '../api/studyApi';
import { addDays } from '../stem/studyDays';
import { parseDateValue } from './dateInput';
import { getLocale } from './timezone';

/** The weeks that end with the one of today, from Sunday to Saturday. A day after today is null. */
export function calendarWeeks(today: string, count: number): (string | null)[][] {
  const first = addDays(today, -parseDateValue(today)!.getDay() - (count - 1) * 7);
  return Array.from({ length: count }, (_, week) =>
    Array.from({ length: 7 }, (_, row) => {
      const day = addDays(first, week * 7 + row);
      return day <= today ? day : null;
    }),
  );
}

/** The names of the months above the weeks. A month with less than three weeks at an edge has no place for its name. */
export function monthLabels(weeks: (string | null)[][]): { week: number; name: string }[] {
  const months = weeks.map(([sunday]) => sunday!.slice(0, 7));
  const starts = months.flatMap((month, week) => (month === months[week - 1] ? [] : [week]));
  return starts
    .filter((week, index) => (starts[index + 1] ?? weeks.length) - week >= 3)
    .map((week) => ({
      week,
      name: parseDateValue(`${months[week]}-01`)!.toLocaleDateString(getLocale(), { month: 'short' }),
    }));
}

/**
 * The days in a row with any study. `days` starts with the oldest one. The current row continues until
 * the end of the day after the last study, as `streaks` in `Server/src/day.rs`.
 */
export function studyStreak(days: StudyDay[], today: string): { current: number; longest: number } {
  let [current, longest, previous] = [0, 0, ''];
  for (const { day } of days) {
    if (day > today) break;
    current = previous && addDays(previous, 1) === day ? current + 1 : 1;
    longest = Math.max(longest, current);
    previous = day;
  }
  return { current: previous && previous >= addDays(today, -1) ? current : 0, longest };
}

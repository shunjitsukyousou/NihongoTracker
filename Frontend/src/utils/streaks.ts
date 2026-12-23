import type { Streak } from '../api/studyApi';
import { addDays } from '../stem/studyDays';

/** The same rule as `streaks` in `Server/src/day.rs`. The days are sorted, without doubles. */
export function streaksOf(days: string[], today: string): Streak {
  let [current, longest, previous] = [0, 0, ''];
  for (const day of days.filter((other) => other <= today)) {
    current = previous && addDays(previous, 1) === day ? current + 1 : 1;
    longest = Math.max(longest, current);
    previous = day;
  }
  // The streak continues until the end of the day after the last log.
  return { current: previous && addDays(previous, 1) >= today ? current : 0, longest };
}

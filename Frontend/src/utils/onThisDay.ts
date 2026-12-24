import type { StudyDay } from '../api/studyApi';
import type { StudyScope } from '../store/studyScope';
import { plural } from './plural';

/** The same day in the years before with study of the chosen side, newest first. */
export function pastYears(days: StudyDay[], today: string, scope: StudyScope): string[] {
  return days
    .filter(({ day }) => day < today && day.slice(5) === today.slice(5))
    .filter(({ languages, stem }) => (scope !== 'stem' && languages) || (scope !== 'languages' && stem))
    .map(({ day }) => day)
    .reverse();
}

export function yearsAgo(day: string, today: string): string {
  const years = Number(today.slice(0, 4)) - Number(day.slice(0, 4));
  return `${years} ${plural(years, 'year', 'years')} ago`;
}

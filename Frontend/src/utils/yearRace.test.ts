import { expect, it } from 'vitest';
import type { StudyDay } from '../api/studyApi';
import { yearRace } from './yearRace';

const languages = (minutes: number) => ({ minutes, episodes: 0, pages: 0, chars: 0, xp: 0 });
const stem = (minutes: number) => ({ minutes, reviewMinutes: 0, reviews: 0, reviewsRight: 0, exercises: 0, right: 0, pages: 0, videos: 0, lectures: 0 });
const at = (race: ReturnType<typeof yearRace>, label: string) => {
  const index = race.days.findIndex((day) => day.label === label);
  return [race.now[index], race.before?.[index]];
};

const study: StudyDay[] = [
  { day: '2024-12-31', languages: languages(500) },
  { day: '2025-01-02', languages: languages(60), stem: stem(30) },
  { day: '2025-12-30', languages: languages(40) },
  { day: '2026-01-01', languages: languages(20) },
  { day: '2026-01-03', stem: stem(15) },
  { day: '2026-01-05', languages: languages(99) },
];

it('climbs through both years, and stops this year today', () => {
  const race = yearRace(study, '2026-01-03', 'both');
  expect(race.days).toHaveLength(365);
  expect([at(race, 'Jan 1'), at(race, 'Jan 2'), at(race, 'Jan 3'), at(race, 'Jan 4')]).toEqual([[20, 0], [20, 90], [35, 90], [null, 90]]);
  expect(at(race, 'Dec 31')).toEqual([null, 130]);
  expect([race.total, race.sameDay]).toEqual([35, 90]);
  expect(race.days.filter(({ isMonthStart }) => isMonthStart)).toHaveLength(12);
});

it('counts only the chosen side', () => {
  expect(yearRace(study, '2026-01-03', 'languages')).toMatchObject({ total: 20, sameDay: 60 });
  expect(yearRace(study, '2026-01-03', 'stem')).toMatchObject({ total: 15, sameDay: 30 });
});

it('has no last year without its study', () => {
  expect(yearRace(study, '2024-12-31', 'both')).toMatchObject({ before: null, total: 500, sameDay: 0 });
});

it('compares February 29 with the end of February', () => {
  const days = [
    { day: '2027-02-28', languages: languages(10) },
    { day: '2027-03-01', languages: languages(5) },
    { day: '2028-02-28', languages: languages(1) },
    { day: '2028-02-29', languages: languages(2) },
  ];
  const leap = yearRace(days, '2028-02-29', 'both');
  expect(leap.days).toHaveLength(366);
  expect([at(leap, 'Feb 29'), at(leap, 'Mar 1')]).toEqual([[3, 10], [null, 15]]);
  expect(leap.sameDay).toBe(10);
  // The year after has no such day, so its line stays level there.
  const after = yearRace([...days, { day: '2029-02-28', languages: languages(7) }], '2029-03-01', 'both');
  expect([at(after, 'Feb 28'), at(after, 'Feb 29'), at(after, 'Mar 1')]).toEqual([[7, 1], [7, 3], [7, 3]]);
});

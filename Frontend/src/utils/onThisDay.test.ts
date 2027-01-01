import { expect, it } from 'vitest';
import type { StudyDay } from '../api/studyApi';
import { pastYears, yearsAgo } from './onThisDay';

const languages = { minutes: 30, episodes: 0, pages: 0, chars: 0, xp: 60 };
const stem = { minutes: 20, reviewMinutes: 0, reviews: 0, reviewsRight: 0, exercises: 0, right: 0, pages: 0, videos: 0, lectures: 0 };
const days: StudyDay[] = [
  { day: '2023-12-24', stem },
  { day: '2024-12-24', languages },
  { day: '2025-12-23', languages, stem },
  { day: '2025-12-24', languages, stem },
  { day: '2026-11-24', languages, stem },
  { day: '2026-12-24', languages, stem },
];

it('finds the same day of the years before, newest first', () => {
  expect(pastYears(days, '2026-12-24', 'both')).toEqual(['2025-12-24', '2024-12-24', '2023-12-24']);
  expect(pastYears(days, '2026-12-24', 'languages')).toEqual(['2025-12-24', '2024-12-24']);
  expect(pastYears(days, '2026-12-24', 'stem')).toEqual(['2025-12-24', '2023-12-24']);
});

it('finds February 29 only in leap years', () => {
  const leap = [{ day: '2024-02-29', languages }, { day: '2027-02-28', languages }, { day: '2027-03-01', languages }];
  expect(pastYears(leap, '2028-02-29', 'both')).toEqual(['2024-02-29']);
  expect(pastYears(leap, '2028-02-28', 'both')).toEqual(['2027-02-28']);
});

it('names the distance in years', () => {
  expect(yearsAgo('2025-12-24', '2026-12-24')).toBe('1 year ago');
  expect(yearsAgo('2023-12-24', '2026-12-24')).toBe('3 years ago');
});

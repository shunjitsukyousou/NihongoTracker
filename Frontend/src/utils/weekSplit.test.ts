import { expect, it } from 'vitest';
import type { StudyDay } from '../api/studyApi';
import { readSplit, splitSum, weekParts } from './weekSplit';

const sum = (minutes: number) => ({ minutes, episodes: 0, pages: 0, chars: 0, xp: 0 });
const stem = (minutes: number) => ({ minutes, reviewMinutes: 0, reviews: 0, reviewsRight: 0, exercises: 0, right: 0, pages: 0, videos: 0, lectures: 0 });
const WEEK = { from: '2026-12-28', to: '2027-01-03' };

it('compares the parts of the studied time with the wanted ones', () => {
  const days: StudyDay[] = [
    { day: '2026-12-27', byLanguage: { ja: sum(500) } },
    { day: '2026-12-28', byLanguage: { ja: sum(100), zh: sum(20) }, stem: stem(30) },
    { day: '2027-01-03', byLanguage: { ja: sum(20) }, stem: stem(30) },
  ];
  expect(weekParts(days, WEEK, { ja: 40, zh: 30, stem: 30 })).toEqual({
    total: 200,
    parts: [
      { id: 'ja', minutes: 120, real: 60, wanted: 40, over: 40 },
      { id: 'zh', minutes: 20, real: 10, wanted: 30, over: -40 },
      { id: 'stem', minutes: 60, real: 30, wanted: 30, over: 0 },
    ],
  });
});

it('shows a language outside the split, and a week without study', () => {
  const days: StudyDay[] = [{ day: '2026-12-28', byLanguage: { ja: sum(30), ko: sum(10) } }];
  expect(weekParts(days, WEEK, { ja: 100 }).parts).toEqual([
    { id: 'ja', minutes: 30, real: 75, wanted: 100, over: -10 },
    { id: 'ko', minutes: 10, real: 25, wanted: 0, over: 10 },
  ]);
  expect(weekParts([], WEEK, { ja: 100 })).toEqual({ total: 0, parts: [{ id: 'ja', minutes: 0, real: 0, wanted: 100, over: 0 }] });
});

it('reads parts only when they add up to 100', () => {
  expect(readSplit({ ja: '60', zh: '', stem: ' 40 ' })).toEqual({ ja: 60, stem: 40 });
  expect(readSplit({ ja: '60', stem: '30' })).toBeNull();
  expect(readSplit({ ja: '100', stem: 'x' })).toBeNull();
  expect(readSplit({ ja: '99.5', stem: '0.5' })).toBeNull();
  expect(splitSum({ ja: '60', zh: '', stem: 'x' })).toBe(60);
});

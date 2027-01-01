import { expect, it } from 'vitest';
import type { Study } from '../api/studyApi';
import { sharedMinutes } from './period';
import { languagesOfDays, studyOfLanguage, withShared } from './studyLanguage';

const sum = (minutes: number) => ({ minutes, episodes: 0, pages: 0, chars: 0, xp: minutes });
const stem = { minutes: 45, reviewMinutes: 0, reviews: 0, reviewsRight: 0, exercises: 0, right: 0, pages: 0, videos: 0, lectures: 0 };
const streak = (current: number) => ({ current, longest: current });
const study: Study = {
  today: '2026-12-22',
  days: [
    { day: '2026-12-20', languages: sum(10), byLanguage: { ja: sum(10) } },
    { day: '2026-12-21', languages: sum(20), byLanguage: { ja: sum(20) }, stem },
    { day: '2026-12-22', languages: sum(50), byLanguage: { ja: sum(20), zh: sum(30) }, stem },
  ],
  totals: { languages: sum(80), byLanguage: { ja: sum(50), zh: sum(30) }, stem: { minutes: 90, xp: 5 }, shared: {} },
  streaks: {
    languages: streak(3), byLanguage: { ja: streak(3), zh: streak(1) }, stem: streak(2), bySubject: {},
    both: streak(2), bothByLanguage: { ja: streak(2), zh: streak(1) },
  },
};

it('keeps one language and all of STEM', () => {
  const { days, totals, streaks } = studyOfLanguage(study, 'zh');
  expect(days.map(({ day, languages }) => [day, languages?.minutes])).toEqual([['2026-12-21', undefined], ['2026-12-22', 30]]);
  expect([totals.languages.minutes, totals.stem.minutes]).toEqual([30, 90]);
  expect([streaks.languages, streaks.both, streaks.stem]).toEqual([streak(1), streak(1), streak(2)]);
});

it('gives zeros for a language without logs, and all languages without a choice', () => {
  const korean = studyOfLanguage(study, 'ko');
  expect([korean.totals.languages.minutes, korean.streaks.both.longest, korean.days.length]).toEqual([0, 0, 2]);
  expect(studyOfLanguage(study, undefined)).toBe(study);
});

it('lists the languages with time, the learned ones first', () => {
  const days = [...study.days, { day: '2026-12-23', languages: sum(5), byLanguage: { ko: sum(5), en: sum(0) } }];
  expect(languagesOfDays(days, ['zh', 'es', 'ja'])).toEqual(['zh', 'ja', 'ko']);
});

it('adds the time of STEM in a language to the languages', () => {
  const [first, ...rest] = study.days;
  const shared = { zh: 25 };
  const own = { ...study, days: [{ ...first, stem, shared }, ...rest], totals: { ...study.totals, shared } };
  const { days, totals } = withShared(own);
  expect([days[0].languages?.minutes, days[0].byLanguage?.ja.minutes, days[0].byLanguage?.zh.minutes]).toEqual([35, 10, 25]);
  expect([totals.languages.minutes, totals.byLanguage.zh.minutes, totals.stem.minutes]).toEqual([105, 55, 90]);
  expect(studyOfLanguage(withShared(own), 'zh').days[0].languages?.minutes).toBe(25);
  expect(sharedMinutes(own.days, { from: first.day }, 'ja') + sharedMinutes(own.days, { from: first.day })).toBe(25);
  // The view of both sides keeps the time once.
  expect(studyOfLanguage(own, undefined).days[0].languages?.minutes).toBe(10);
});

import type { Study, StudyDay } from '../api/studyApi';

const NO_STREAK = { current: 0, longest: 0 };

/** The study with only one language on the side of the languages. Undefined keeps all languages. */
export function studyOfLanguage(study: Study, language: string | undefined): Study {
  if (!language) return study;
  const { days, totals, streaks } = study;
  return {
    ...study,
    days: days
      .map((day) => ({ ...day, languages: day.byLanguage?.[language] }))
      .filter((day) => day.languages || day.stem),
    totals: { ...totals, languages: totals.byLanguage[language] ?? { minutes: 0, xp: 0 } },
    streaks: {
      ...streaks,
      languages: streaks.byLanguage[language] ?? NO_STREAK,
      both: streaks.bothByLanguage[language] ?? NO_STREAK,
    },
  };
}

/** The languages with time in these days: the learned ones in their order, then the others. */
export function languagesOfDays(days: StudyDay[], learned: string[]): string[] {
  const used = new Set(days.flatMap(({ byLanguage = {} }) => Object.keys(byLanguage).filter((code) => byLanguage[code].minutes > 0)));
  return [...learned.filter((code) => used.has(code)), ...[...used].filter((code) => !learned.includes(code)).sort()];
}

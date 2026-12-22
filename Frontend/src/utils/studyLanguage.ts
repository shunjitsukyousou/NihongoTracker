import type { Study } from '../api/studyApi';

const NO_STREAK = { current: 0, longest: 0 };

/** The study with only one language on the side of the languages. Undefined keeps all languages. */
export function studyOfLanguage(study: Study, language: string | undefined): Study {
  // An answer that an older version of the app saved on the phone has no parts.
  if (!language || !study.totals.byLanguage) return study;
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

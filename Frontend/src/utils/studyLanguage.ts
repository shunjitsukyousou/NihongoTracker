import type { LanguageSum, Study, StudyDay } from '../api/studyApi';

const NO_STREAK = { current: 0, longest: 0 };

const add = (sum: LanguageSum | undefined, minutes: number): LanguageSum => ({
  episodes: 0, pages: 0, chars: 0, xp: 0, ...sum, minutes: (sum?.minutes ?? 0) + minutes,
});

function addShared(byLanguage: Record<string, LanguageSum>, shared: Record<string, number>) {
  const added = Object.entries(shared).map(([code, minutes]) => [code, add(byLanguage[code], minutes)]);
  return { ...byLanguage, ...Object.fromEntries(added) } as Record<string, LanguageSum>;
}

const sumOf = (shared: Record<string, number>) => Object.values(shared).reduce((sum, minutes) => sum + minutes, 0);

/**
 * The study with the time of STEM in a language on the side of the languages. Use it only for a view
 * without STEM, because `stem` has this time too.
 */
export function withShared(study: Study): Study {
  const { days, totals } = study;
  return {
    ...study,
    days: days.map((day) =>
      day.shared
        ? { ...day, languages: add(day.languages, sumOf(day.shared)), byLanguage: addShared(day.byLanguage ?? {}, day.shared) }
        : day,
    ),
    totals: {
      ...totals,
      languages: { ...totals.languages, minutes: totals.languages.minutes + sumOf(totals.shared) },
      byLanguage: addShared(totals.byLanguage, totals.shared),
    },
  };
}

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

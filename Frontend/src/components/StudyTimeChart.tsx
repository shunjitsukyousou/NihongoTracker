import { useLanguageColor } from '../hooks/useLanguageColor';
import { useImmersionLanguages } from '../hooks/useLogLanguage';
import { usePeriod } from '../hooks/usePeriod';
import { useLanguageStudy } from '../hooks/useStudy';
import { useThemeColors } from '../hooks/useThemeColors';
import { minutesText } from '../stem/labels';
import { useShownLanguage } from '../hooks/useShownLanguage';
import { useStatsLanguage } from '../store/statsLanguage';
import { languageName } from '../utils/immersionLanguages';
import { isInRange, rangeText, sideMinutes } from '../utils/period';
import { languagesOfDays } from '../utils/studyLanguage';
import PeriodPicker from './PeriodPicker';
import PictureButton from './PictureButton';
import StatsLanguageSwitcher from './StatsLanguageSwitcher';
import TimeChart from './TimeChart';
import QueryError from './ui/QueryError';

/** The time of languages and STEM together. */
export default function StudyTimeChart() {
  const { data, isError, error, isFetching, refetch, chosenName } = useLanguageStudy('both');
  const { today, period, range, typed, setPeriod } = usePeriod();
  const { primary, secondary } = useThemeColors(1);
  const learned = useImmersionLanguages();
  const chosen = useStatsLanguage();
  const colorOf = useLanguageColor();
  const days = (data?.days ?? []).filter(({ day }) => isInRange(day, range));
  const language = useShownLanguage();
  const sum = sideMinutes(days, {});
  const shown = chosen ? [chosen] : languagesOfDays(days, learned);
  const languages =
    learned.length > 1
      ? shown.map((code) => ({
          label: languageName(code),
          color: colorOf(code),
          days: days.map(({ day, byLanguage }) => ({ day, minutes: byLanguage?.[code]?.minutes ?? 0 })),
        }))
      : [{ label: 'Languages', color: primary, days: days.map(({ day, languages: all }) => ({ day, minutes: all?.minutes ?? 0 })) }];
  return (
    <section className="surface space-y-4 p-4 sm:p-6" aria-label="Time of both">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">All study</h2>
          <p className="text-sm text-base-content/80 tabular-nums">
            {minutesText(sum.both)}: {chosenName ?? 'languages'} {minutesText(sum.languages)}, STEM {minutesText(sum.stem)}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="contents" data-no-picture>
            <StatsLanguageSwitcher />
            <PeriodPicker period={period} range={typed} onChange={setPeriod} />
          </div>
          <PictureButton title="All study" details={[language, 'STEM', rangeText(range, today)]} />
        </div>
      </div>
      {!data ? (
        isError ? (
          <QueryError error={error} onRetry={() => void refetch()} retrying={isFetching} />
        ) : (
          <div className="skeleton h-72 rounded-box" />
        )
      ) : days.length ? (
        <TimeChart
          label="Time of languages and STEM"
          from={range.from || days[0].day}
          to={range.to || today}
          series={[
            ...languages,
            { label: 'STEM', color: secondary, days: days.map(({ day, stem }) => ({ day, minutes: stem?.minutes ?? 0 })) },
          ]}
        />
      ) : (
        <p className="py-12 text-center text-base-content/70">No study in this period.</p>
      )}
    </section>
  );
}

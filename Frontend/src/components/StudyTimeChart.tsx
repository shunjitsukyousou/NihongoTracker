import { usePeriod } from '../hooks/usePeriod';
import { useStudy } from '../hooks/useStudy';
import { useThemeColors } from '../hooks/useThemeColors';
import { minutesText } from '../stem/labels';
import { isInRange, sideMinutes } from '../utils/period';
import PeriodPicker from './PeriodPicker';
import TimeChart from './TimeChart';
import QueryError from './ui/QueryError';

/** The time of languages and STEM together. */
export default function StudyTimeChart() {
  const { data, isError, error, isFetching, refetch } = useStudy();
  const { today, period, range, typed, setPeriod } = usePeriod();
  const { primary, secondary } = useThemeColors(1);
  const days = (data?.days ?? []).filter(({ day }) => isInRange(day, range));
  const sum = sideMinutes(days, {});
  return (
    <section className="surface space-y-4 p-4 sm:p-6" aria-label="Time of both">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">All study</h2>
          <p className="text-sm text-base-content/80 tabular-nums">
            {minutesText(sum.both)}: languages {minutesText(sum.languages)}, STEM {minutesText(sum.stem)}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <PeriodPicker period={period} range={typed} onChange={setPeriod} />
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
            { label: 'Languages', color: primary, days: days.map(({ day, languages }) => ({ day, minutes: languages?.minutes ?? 0 })) },
            { label: 'STEM', color: secondary, days: days.map(({ day, stem }) => ({ day, minutes: stem?.minutes ?? 0 })) },
          ]}
        />
      ) : (
        <p className="py-12 text-center text-base-content/70">No study in this period.</p>
      )}
    </section>
  );
}

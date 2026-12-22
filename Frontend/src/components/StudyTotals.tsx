import { Flame } from 'lucide-react';
import { useLanguageStudy } from '../hooks/useStudy';
import { minutesText } from '../stem/labels';
import { periodRange, sideMinutes } from '../utils/period';
import { plural } from '../utils/plural';
import QueryError from './ui/QueryError';

/** The time of today and of this month on both sides, and the streak of the days with both. */
export default function StudyTotals() {
  const { data, isError, error, isFetching, refetch, chosenName } = useLanguageStudy();
  if (!data && isError) return <QueryError error={error} onRetry={() => void refetch()} retrying={isFetching} />;
  if (!data) return <div className="skeleton h-28 rounded-box" />;
  const { today, days, streaks } = data;
  const parts = [
    { title: 'All study today', sum: sideMinutes(days, periodRange('today', today, 1)) },
    { title: 'All study this month', sum: sideMinutes(days, periodRange('month', today, 1)) },
  ];
  const { current, longest } = streaks.both;
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {parts.map(({ title, sum }) => (
        <section key={title} className="surface min-w-0 p-4" aria-label={title}>
          <h2 className="text-sm text-base-content/70">{title}</h2>
          <p className="text-xl font-bold tabular-nums sm:text-2xl">{minutesText(sum.both)}</p>
          <p className="mt-1 text-sm text-base-content/80 tabular-nums">
            {chosenName ?? 'Languages'} {minutesText(sum.languages)}
            <br />
            STEM {minutesText(sum.stem)}
          </p>
        </section>
      ))}
      <section className="surface col-span-2 min-w-0 p-4 sm:col-span-1" aria-label="Streak of both">
        <h2 className="text-sm text-base-content/70">Days with both</h2>
        <p className="flex items-center gap-2 text-xl font-bold tabular-nums sm:text-2xl">
          <Flame className="h-5 w-5 text-secondary" aria-hidden="true" />
          {current} {plural(current, 'day', 'days')}
        </p>
        <p className="mt-1 text-sm text-base-content/80 tabular-nums">Longest: {longest}</p>
      </section>
    </div>
  );
}

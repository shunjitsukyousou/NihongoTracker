import { useQueries, useQuery } from '@tanstack/react-query';
import { TrendingUp } from 'lucide-react';
import { getInsightsFn } from '../../api/insightsApi';
import { getStemInsightsFn, getStemStatsFn } from '../../api/stemApi';
import LineChart from '../../components/LineChart';
import ComparePeriods, { CompareBars, CompareTable, type CompareRow } from '../../components/insights/ComparePeriods';
import DigestCard from '../../components/insights/DigestCard';
import QueryError from '../../components/ui/QueryError';
import { Skeleton } from '../../components/ui/Skeleton';
import { useMonthLabels } from '../../hooks/useMonthLabels';
import { useThemeColors } from '../../hooks/useThemeColors';
import { percentChange, type PeriodPair } from '../../utils/comparePeriods';
import { numberText } from '../../utils/numberText';
import { hoursText } from '../../utils/yearText';
import { accuracyText } from '../labels';
import { stemKeys } from '../queryKeys';
import { useStemTopics } from '../queries';
import type { InsightMonth, StemStats } from '../types';
import PictureButton from '../../components/PictureButton';

const DIGEST_MONTHS = 6;

/** The trends of STEM, the comparison of two periods, and the summaries. */
export default function StemInsights() {
  const months = useQuery({ queryKey: stemKeys.insights, queryFn: getStemInsightsFn });
  const insights = useQuery({
    queryKey: ['insights', 'overview', DIGEST_MONTHS, undefined],
    queryFn: () => getInsightsFn(DIGEST_MONTHS),
  });
  return (
    <div className="space-y-6">
      {months.data ? (
        <TrendCard months={months.data} />
      ) : months.isError ? (
        <QueryError error={months.error} onRetry={() => void months.refetch()} retrying={months.isFetching} />
      ) : (
        <Skeleton className="h-72 w-full" />
      )}
      <ComparePeriods>{(periods) => <StemComparison periods={periods} />}</ComparePeriods>
      {insights.data && <DigestCard digest={insights.data.digest} />}
    </div>
  );
}

const part = (right: number, all: number) => (all ? Math.round((right / all) * 100) : null);

function TrendCard({ months }: { months: InsightMonth[] }) {
  const { primary, secondary } = useThemeColors(1);
  const labels = useMonthLabels(months.map(({ month }) => month));
  const line = (label: string, color: string, data: (number | null)[]) => ({
    label,
    data,
    borderColor: color,
    backgroundColor: color,
    spanGaps: true,
  });
  return (
    <section className="card surface" aria-label="Exercises by month">
      <div className="card-body gap-4">
        <div className="flex items-start justify-between gap-3">
          <h2 className="card-title">
            <TrendingUp className="h-5 w-5" />
            Exercises by month
          </h2>
          <PictureButton title="Exercises by month" />
        </div>
        {months.some(({ exercises, reviews }) => exercises + reviews > 0) ? (
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="min-w-0" role="img" aria-label="Right answers">
              <h3 className="mb-2 text-sm font-semibold text-base-content/70">Right answers</h3>
              <LineChart
                compact
                data={{
                  labels,
                  datasets: [
                    line('First try (%)', primary, months.map(({ right, exercises }) => part(right, exercises))),
                    line('Reviews (%)', secondary, months.map(({ reviewsRight, reviews }) => part(reviewsRight, reviews))),
                  ],
                }}
              />
            </div>
            <div className="min-w-0" role="img" aria-label="Speed">
              <h3 className="mb-2 text-sm font-semibold text-base-content/70">Speed</h3>
              <LineChart
                compact
                data={{
                  labels,
                  datasets: [
                    line(
                      'Exercises per hour',
                      primary,
                      months.map(({ exercisesPerHour }) => exercisesPerHour && Number(exercisesPerHour.toFixed(1))),
                    ),
                  ],
                }}
              />
            </div>
          </div>
        ) : (
          <p className="text-sm text-base-content/70">No exercises in the last 12 months.</p>
        )}
      </div>
    </section>
  );
}

function StemComparison({ periods }: { periods: PeriodPair }) {
  const { tree } = useStemTopics();
  const filters = [
    { from: periods.aStart, to: periods.aEnd },
    { from: periods.bStart, to: periods.bEnd },
  ];
  const queries = useQueries({
    queries: filters.map((filter) => ({ queryKey: stemKeys.stats(filter), queryFn: () => getStemStatsFn(filter) })),
  });
  const [a, b] = queries.map((query) => query.data);
  const failed = queries.find((query) => query.isError);
  if (failed) return <QueryError error={failed.error} onRetry={() => void failed.refetch()} retrying={failed.isFetching} />;
  if (!a || !b) return <Skeleton className="h-64 w-full" />;

  const amount = (label: string, value: (stats: StemStats) => number | null, text: (value: number) => string = numberText): CompareRow => {
    const [first, second] = [value(a), value(b)];
    const shown = (number: number | null) => (number === null ? '-' : text(number));
    return { key: label, label, a: shown(first), b: shown(second), change: percentChange(first, second) };
  };
  /** The change of a share is in points, because a percentage of a percentage misleads. */
  const share = (label: string, right: 'right' | 'reviewsRight', all: 'exercises' | 'reviews'): CompareRow => {
    const text = ({ totals }: StemStats) => accuracyText({ right: totals[right], tried: totals[all] }) ?? '-';
    const [first, second] = [a, b].map(({ totals }) => part(totals[right], totals[all]));
    const change = first === null || second === null ? null : first - second;
    return { key: label, label, a: text(a), b: text(b), change, unit: ' pts' };
  };
  const minutesOf = (stats: StemStats, subject: string) => stats.days.reduce((sum, day) => sum + (day.subjects[subject] ?? 0), 0);
  const subjects = tree
    .below(null)
    .map(({ _id: key, name: label }) => ({ key, label, a: minutesOf(a, key), b: minutesOf(b, key) }))
    .filter((row) => row.a + row.b > 0)
    .sort((first, second) => second.a + second.b - (first.a + first.b));

  return (
    <>
      <CompareTable
        periods={periods}
        rows={[
          amount('XP', ({ totals }) => totals.xp, (xp) => numberText(Math.round(xp))),
          amount('Study time', ({ totals }) => totals.minutes, hoursText),
          amount('Active days', ({ days }) => days.length),
          amount('New exercises', ({ totals }) => totals.exercises),
          share('Right first try', 'right', 'exercises'),
          amount('Exercises per hour', ({ totals }) => totals.exercisesPerHour, (speed) => String(Number(speed.toFixed(1)))),
          amount('Reviews', ({ totals }) => totals.reviews),
          share('Right in reviews', 'reviewsRight', 'reviews'),
        ]}
      />
      <CompareBars title="Time by subject" rows={subjects} />
    </>
  );
}

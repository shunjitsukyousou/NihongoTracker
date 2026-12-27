import { useQuery } from '@tanstack/react-query';
import { getStemHoursFn, type StemStatsFilter } from '../../api/stemApi';
import HourChart from '../../components/stats/HourChart';
import { StatsCard } from '../../components/stats/StatsParts';
import QueryError from '../../components/ui/QueryError';
import { useThemeColors } from '../../hooks/useThemeColors';
import { bestHour, hourText, MIN_HOUR_TRIES, rightByHour } from '../../utils/bestHours';
import { stemKeys } from '../queryKeys';

/** The right first tries and the right reviews in each hour of the day. */
export default function RightByHour({ filter }: { filter: StemStatsFilter }) {
  const { primary, secondary } = useThemeColors(1);
  const { data, error, isFetching, refetch } = useQuery({ queryKey: stemKeys.hours(filter), queryFn: () => getStemHoursFn(filter) });
  if (!data)
    return error ? (
      <QueryError error={error} onRetry={() => void refetch()} retrying={isFetching} />
    ) : (
      <div className="skeleton h-96 rounded-box" />
    );
  const series = [
    { label: 'First try', color: primary, data: rightByHour(data.map(({ exercises, right }) => ({ all: exercises, right }))) },
    { label: 'Reviews', color: secondary, data: rightByHour(data.map(({ reviews, reviewsRight }) => ({ all: reviews, right: reviewsRight }))) },
  ].filter((row) => row.data.some((value) => value !== null));
  return (
    <StatsCard isChart title="Right answers by hour of the day">
      {series.length ? (
        <>
          {series.map(({ label, data: values }) => {
            const best = bestHour(values);
            return (
              best && (
                <p key={label}>
                  {label}: best from {hourText(best.hour)} to {hourText((best.hour + 1) % 24)}, with <strong>{best.value}%</strong> right.
                </p>
              )
            );
          })}
          <HourChart label="Right answers by hour of the day" series={series} valueText={(value) => `${value}%`} />
          <p className="text-sm text-base-content/70">An hour needs {MIN_HOUR_TRIES} exercises.</p>
        </>
      ) : (
        <p className="py-6 text-center text-base-content/70">No hour of the day has {MIN_HOUR_TRIES} exercises in this period.</p>
      )}
    </StatsCard>
  );
}

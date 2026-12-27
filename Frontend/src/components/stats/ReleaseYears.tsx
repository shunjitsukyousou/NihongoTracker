import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getReleasesFn } from '../../api/trackerApi';
import { getMediaTypeColor } from '../../constants/mediaColors';
import { useStatsLanguage } from '../../store/statsLanguage';
import { getLogTypeLabel } from '../../utils/logTypes';
import { numberText } from '../../utils/numberText';
import { plural } from '../../utils/plural';
import { middleYear, releaseChart, type ReleaseMeasure } from '../../utils/releaseYears';
import { hoursText } from '../../utils/statsText';
import QueryError from '../ui/QueryError';
import { BTN } from '../ui/buttons';
import { StackedChart, StatsCard } from './StatsParts';

const MEASURES: { id: ReleaseMeasure; label: string }[] = [
  { id: 'titles', label: 'Titles' },
  { id: 'minutes', label: 'Hours' },
];
const titlesText = (count: number) => `${numberText(count)} ${plural(count, 'title', 'titles')}`;

/** The titles of the owner by the year in which they came out. */
export default function ReleaseYears({ username }: { username: string }) {
  const [measure, setMeasure] = useState<ReleaseMeasure>('titles');
  const language = useStatsLanguage();
  const { data, error, isFetching, refetch } = useQuery({
    queryKey: ['user-releases', username, language],
    queryFn: () => getReleasesFn(username, language),
  });
  if (!data)
    return error ? (
      <QueryError error={error} onRetry={() => void refetch()} retrying={isFetching} />
    ) : (
      <div className="skeleton h-96 rounded-box" />
    );
  const { years, without } = data;
  const middle = middleYear(years, measure);
  const { labels, series } = releaseChart(years, measure);
  const isTime = measure === 'minutes';
  return (
    <StatsCard isChart title="When your titles are from">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-base-content/70">
          {middle !== null && `Half of your ${isTime ? 'time is in titles' : 'titles are'} from ${middle} or later.`}
        </p>
        <div className="join" role="group" aria-label="Measure of the release years">
          {MEASURES.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              aria-pressed={measure === id}
              className={measure === id ? BTN.segmentActive : BTN.segment}
              onClick={() => setMeasure(id)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      {series.length ? (
        <StackedChart
          label={`${isTime ? 'Hours' : 'Titles'} by release year`}
          labels={labels}
          series={series.map(({ type, data: values }) => ({ label: getLogTypeLabel(type) ?? type, color: getMediaTypeColor(type), data: values }))}
          valueText={isTime ? hoursText : titlesText}
          isTime={isTime}
        />
      ) : (
        <p className="py-12 text-center text-base-content/70">No title with a known year yet.</p>
      )}
      {without.titles > 0 && (
        <p className="text-sm text-base-content/70">
          {titlesText(without.titles)} {plural(without.titles, 'has', 'have')} no known year
          {isTime && without.minutes > 0 && ` (${hoursText(without.minutes)})`}.
        </p>
      )}
    </StatsCard>
  );
}

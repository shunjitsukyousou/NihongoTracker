import { useState } from 'react';
import { getMediaTypeColor } from '../../constants/mediaColors';
import { minutesText } from '../../stem/labels';
import { getLogTypeLabel } from '../../utils/logTypes';
import { numberText } from '../../utils/numberText';
import { chartBuckets } from '../../utils/period';
import {
  loggedDays,
  metricTotal,
  rankTypes,
  summarize,
  sumByKey,
  type StatsMetric,
  type TypeStats,
} from '../../utils/statsReport';
import { hoursText } from '../../utils/statsText';
import LanguageStreaks from '../LanguageStreaks';
import PersonalRecords from './PersonalRecords';
import { MetricTiles, RankedBars, StackedChart, StatsCard, StatsFacts } from './StatsParts';

const METRICS: { id: StatsMetric; label: string }[] = [
  { id: 'time', label: 'Time' },
  { id: 'xp', label: 'XP' },
  { id: 'logs', label: 'Logs' },
  { id: 'chars', label: 'Characters' },
];

const valueText = (metric: StatsMetric, value: number) => (metric === 'time' ? hoursText(value) : numberText(value));

interface StatsOverviewProps {
  /** The numbers of the chosen types. */
  stats: TypeStats[];
  /** The same types in the period before. */
  previous?: { stats: TypeStats[]; name: string };
  from?: string;
  to: string;
  dayCount: number;
  onlyImmersedDays: boolean;
  /** The streaks and the records count all logs, so chosen titles have none. */
  hasStreaks: boolean;
}

export default function StatsOverview({ stats, previous, from, to, dayCount, onlyImmersedDays, hasStreaks }: StatsOverviewProps) {
  const [metric, setMetric] = useState<StatsMetric>('time');
  const [chosenType, setChosenType] = useState<string | null>(null);
  const metricLabel = METRICS.find(({ id }) => id === metric)!.label;
  const rows = rankTypes(stats, metric);
  // A new period or metric can have no logs of the chosen type.
  const shownType = rows.some(({ type }) => type === chosenType) ? chosenType : null;
  const logged = loggedDays(stats);
  const first = from ?? logged.from;
  const last = logged.to && logged.to > to ? logged.to : to;
  const summary = summarize(stats, dayCount, onlyImmersedDays);
  const facts = [
    { label: 'Daily average', value: minutesText(summary.averageMinutes) },
    { label: 'Days with immersion', value: `${numberText(summary.immersedDays)} of ${numberText(dayCount)}` },
    { label: 'Episodes', value: numberText(summary.episodes) },
    { label: 'Pages', value: numberText(summary.pages) },
    ...(summary.untracked ? [{ label: 'Logs without a time', value: numberText(summary.untracked) }] : []),
  ];
  return (
    <div className="space-y-5">
      <MetricTiles
        tiles={METRICS.map(({ id, label }) => {
          const value = metricTotal(stats, id);
          return { id, label, value, text: valueText(id, value), before: previous && metricTotal(previous.stats, id) };
        })}
        previousName={previous?.name}
        chosen={metric}
        onChange={setMetric}
      >
        {first && rows.length > 0 && (
          <MetricChart
            metric={metric}
            label={`${metricLabel} by day`}
            stats={shownType ? stats.filter(({ type }) => type === shownType) : stats}
            from={first}
            to={last}
          />
        )}
      </MetricTiles>

      <div className={hasStreaks ? 'grid min-w-0 gap-5 lg:grid-cols-3' : 'grid min-w-0 gap-5 lg:grid-cols-2'}>
        <StatsCard isChart title={`${metricLabel} by type`}>
          <RankedBars
            rows={rows.map(({ type, value, part }) => ({
              id: type,
              label: getLogTypeLabel(type) ?? type,
              value,
              text: `${valueText(metric, value)}, ${Math.round(part * 100)}%`,
              color: getMediaTypeColor(type),
            }))}
            chosen={shownType}
            onChange={setChosenType}
          />
        </StatsCard>
        <div className="flex min-w-0 flex-col gap-5">
          <Balance reading={summary.reading} listening={summary.listening} />
          <StatsCard title="In this period" className="flex-1">
            <StatsFacts facts={facts} />
          </StatsCard>
        </div>
        {hasStreaks && <LanguageStreaks />}
      </div>
      {hasStreaks && <PersonalRecords side="languages" />}
    </div>
  );
}

function Balance({ reading, listening }: { reading: number; listening: number }) {
  const all = reading + listening;
  const part = all ? Math.round((reading / all) * 100) : 0;
  return (
    <StatsCard isChart title="Reading and listening">
      <div className="flex justify-between gap-3">
        <p>
          <span className="block text-xl font-bold">{hoursText(reading)}</span>
          <span className="text-sm text-base-content/70">Reading{all > 0 && `, ${part}%`}</span>
        </p>
        <p className="text-right">
          <span className="block text-xl font-bold">{hoursText(listening)}</span>
          <span className="text-sm text-base-content/70">Listening{all > 0 && `, ${100 - part}%`}</span>
        </p>
      </div>
      <div className="flex h-3 gap-0.5 overflow-hidden rounded-full bg-base-300" aria-hidden="true">
        {reading > 0 && <div className="bg-primary" style={{ width: `${(reading / all) * 100}%` }} />}
        {listening > 0 && <div className="flex-1 bg-accent" />}
      </div>
    </StatsCard>
  );
}

interface MetricChartProps {
  metric: StatsMetric;
  label: string;
  stats: TypeStats[];
  from: string;
  to: string;
}

function MetricChart({ metric, label, stats, from, to }: MetricChartProps) {
  const { buckets, keyOf } = chartBuckets(from, to);
  const series = stats
    .map((type) => ({ type: type.type, sums: sumByKey(type, metric, keyOf) }))
    .filter(({ sums }) => [...sums.values()].some((value) => value > 0))
    .map(({ type, sums }) => ({
      label: getLogTypeLabel(type) ?? type,
      color: getMediaTypeColor(type),
      data: buckets.map(({ key }) => sums.get(key) ?? 0),
    }));
  return (
    <StackedChart
      label={label}
      labels={buckets.map((bucket) => bucket.label)}
      series={series}
      valueText={(value) => valueText(metric, value)}
      isTime={metric === 'time'}
    />
  );
}

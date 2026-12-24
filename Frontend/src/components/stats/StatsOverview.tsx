import { useState, type ReactNode } from 'react';
import { getMediaTypeColor } from '../../constants/mediaColors';
import { useThemeColors } from '../../hooks/useThemeColors';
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
import { getLocale } from '../../utils/timezone';
import BarChart from '../BarChart';
import LanguageStreaks from '../LanguageStreaks';

const METRICS: { id: StatsMetric; label: string }[] = [
  { id: 'time', label: 'Time' },
  { id: 'xp', label: 'XP' },
  { id: 'logs', label: 'Logs' },
  { id: 'chars', label: 'Characters' },
];

/** Such as "49.5 h". Less than one hour stays in minutes. */
const hoursText = (minutes: number) =>
  minutes < 60 ? minutesText(minutes) : `${(minutes / 60).toLocaleString(getLocale(), { maximumFractionDigits: 1 })} h`;
const valueText = (metric: StatsMetric, value: number) => (metric === 'time' ? hoursText(value) : numberText(value));

function changeText(now: number, before: number, than: string): string {
  const change = Math.round((now / before - 1) * 100);
  return change ? `${Math.abs(change)}% ${change > 0 ? 'more' : 'less'} than ${than}` : `Same as ${than}`;
}

interface StatsOverviewProps {
  /** The numbers of the chosen types. */
  stats: TypeStats[];
  /** The same types in the period before. */
  previous?: { stats: TypeStats[]; name: string };
  from?: string;
  to: string;
  dayCount: number;
  onlyImmersedDays: boolean;
}

export default function StatsOverview({ stats, previous, from, to, dayCount, onlyImmersedDays }: StatsOverviewProps) {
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
      <section className="surface overflow-hidden" aria-label="Progress">
        <div className="grid grid-cols-2 lg:grid-cols-4" role="group" aria-label="Measure">
          {METRICS.map(({ id, label }) => {
            const now = metricTotal(stats, id);
            const before = previous ? metricTotal(previous.stats, id) : 0;
            return (
              <button
                key={id}
                type="button"
                aria-pressed={metric === id}
                className={
                  metric === id
                    ? 'flex min-w-0 cursor-pointer flex-col border-t-2 border-primary bg-base-200 px-4 pt-3 pb-4 text-left sm:px-5'
                    : 'flex min-w-0 cursor-pointer flex-col border-t-2 border-transparent px-4 pt-3 pb-4 text-left hover:bg-base-200/50 sm:px-5'
                }
                onClick={() => setMetric(id)}
              >
                <span className="text-sm text-base-content/70">{label}</span>
                <span className="text-xl font-bold break-words sm:text-2xl">{valueText(id, now)}</span>
                {before > 0 && previous && (
                  <span className="text-xs text-base-content/70">{changeText(now, before, previous.name)}</span>
                )}
              </button>
            );
          })}
        </div>
        <div className="border-t border-base-300/50 p-4 sm:p-5">
          {first && rows.length ? (
            <MetricChart
              metric={metric}
              label={`${metricLabel} by day`}
              stats={shownType ? stats.filter(({ type }) => type === shownType) : stats}
              from={first}
              to={last}
            />
          ) : (
            <p className="py-12 text-center text-base-content/70">Nothing to show in this period.</p>
          )}
        </div>
      </section>

      <div className="grid min-w-0 gap-5 lg:grid-cols-3">
        <Card title={`${metricLabel} by type`}>
          {rows.length ? (
            <ul className="space-y-1">
              {rows.map(({ type, value, part }) => (
                <li key={type}>
                  <button
                    type="button"
                    aria-pressed={shownType === type}
                    className={
                      shownType === type
                        ? '-mx-2 block w-[calc(100%+1rem)] cursor-pointer rounded-field bg-base-200 px-2 py-1.5 text-left'
                        : '-mx-2 block w-[calc(100%+1rem)] cursor-pointer rounded-field px-2 py-1.5 text-left hover:bg-base-200/50'
                    }
                    onClick={() => setChosenType(shownType === type ? null : type)}
                  >
                    <span className="flex flex-wrap justify-between gap-x-3 text-sm">
                      <span className="font-medium">{getLogTypeLabel(type)}</span>
                      <span className="text-base-content/70 tabular-nums">
                        {valueText(metric, value)}, {Math.round(part * 100)}%
                      </span>
                    </span>
                    <span className="mt-1.5 block h-2 rounded-full bg-base-300" aria-hidden="true">
                      <span
                        className={shownType && shownType !== type ? 'block h-2 rounded-full opacity-30' : 'block h-2 rounded-full'}
                        style={{ width: `${(value / rows[0].value) * 100}%`, backgroundColor: getMediaTypeColor(type) }}
                      />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-base-content/70">Nothing to show in this period.</p>
          )}
        </Card>
        <div className="flex min-w-0 flex-col gap-5">
          <Balance reading={summary.reading} listening={summary.listening} />
          <Card title="In this period" className="flex-1">
            <dl className="grid grid-cols-2 gap-x-5 gap-y-4">
              {facts.map(({ label, value }) => (
                <div key={label} className="min-w-0">
                  <dt className="text-sm text-base-content/70">{label}</dt>
                  <dd className="text-lg font-semibold">{value}</dd>
                </div>
              ))}
            </dl>
          </Card>
        </div>
        <LanguageStreaks />
      </div>
    </div>
  );
}

function Card({ title, className = '', children }: { title: string; className?: string; children: ReactNode }) {
  return (
    <section className={`surface min-w-0 space-y-3 p-4 sm:p-5 ${className}`} aria-label={title}>
      <h2 className="font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function Balance({ reading, listening }: { reading: number; listening: number }) {
  const all = reading + listening;
  const part = all ? Math.round((reading / all) * 100) : 0;
  return (
    <Card title="Reading and listening">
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
    </Card>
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
  const { baseContent, base100 } = useThemeColors(1);
  const { baseContent: gridColor } = useThemeColors(0.16);
  const { buckets, keyOf } = chartBuckets(from, to);
  const scale = metric === 'time' ? 60 : 1;
  const text = (value: number) => valueText(metric, value * scale);
  const datasets = stats
    .map((type) => ({ type: type.type, sums: sumByKey(type, metric, keyOf) }))
    .filter(({ sums }) => [...sums.values()].some((value) => value > 0))
    .map(({ type, sums }) => ({
      label: getLogTypeLabel(type) ?? type,
      backgroundColor: getMediaTypeColor(type),
      // A line in the color of the surface separates the parts.
      borderColor: base100,
      borderWidth: { top: 1 },
      maxBarThickness: 28,
      data: buckets.map(({ key }) => (sums.get(key) ?? 0) / scale),
    }));
  return (
    <div className="h-72 min-w-0" role="img" aria-label={label}>
      <BarChart
        data={{ labels: buckets.map((bucket) => bucket.label), datasets }}
        valueText={text}
        options={{
          plugins: {
            legend: { align: 'start', labels: { usePointStyle: true, pointStyle: 'circle', boxWidth: 8, boxHeight: 8 } },
            tooltip: {
              filter: ({ parsed }) => (parsed.y ?? 0) > 0,
              callbacks: {
                footer: (items) =>
                  items.length > 1 ? `Total: ${text(items.reduce((sum, { parsed }) => sum + (parsed.y ?? 0), 0))}` : '',
              },
            },
          },
          scales: {
            x: { stacked: true, grid: { display: false }, ticks: { color: baseContent, maxTicksLimit: 12, maxRotation: 0 } },
            y: {
              stacked: true,
              beginAtZero: true,
              grid: { color: gridColor },
              ticks: {
                color: baseContent,
                maxTicksLimit: 6,
                callback: (value) => {
                  const number = Number(value).toLocaleString(getLocale(), { notation: 'compact', maximumFractionDigits: 2 });
                  return metric === 'time' ? `${number} h` : number;
                },
              },
            },
          },
        }}
      />
    </div>
  );
}

import type { ReactNode } from 'react';
import type { Streak } from '../../api/studyApi';
import { useThemeColors } from '../../hooks/useThemeColors';
import { numberText } from '../../utils/numberText';
import { plural } from '../../utils/plural';
import { changeText } from '../../utils/statsText';
import { getLocale } from '../../utils/timezone';
import BarChart from '../BarChart';
import PictureButton from '../PictureButton';

/** The parts that the statistics of the languages and of STEM share. */

interface StatsCardProps {
  title: string;
  className?: string;
  /** Adds the button that saves the card as an image. */
  isChart?: boolean;
  /** What the image says in place of the details of the page. */
  pictureDetails?: string[];
  children: ReactNode;
}

export function StatsCard({ title, className = '', isChart = false, pictureDetails, children }: StatsCardProps) {
  return (
    <section className={`surface min-w-0 space-y-3 p-4 sm:p-5 ${className}`} aria-label={title}>
      <div className="flex items-start justify-between gap-3">
        <h2 className="font-semibold">{title}</h2>
        {isChart && <PictureButton title={title} details={pictureDetails} />}
      </div>
      {children}
    </section>
  );
}

export function StatsFacts({ facts }: { facts: { label: string; value: string }[] }) {
  return (
    <dl className="grid grid-cols-2 gap-x-5 gap-y-4">
      {facts.map(({ label, value }) => (
        <div key={label} className="min-w-0">
          <dt className="text-sm text-base-content/70">{label}</dt>
          <dd className="text-lg font-semibold">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

interface MetricTilesProps<Id extends string> {
  /** `before` is the value of the period before, which `previousName` names. */
  tiles: { id: Id; label: string; text: string; value: number; before?: number }[];
  previousName?: string;
  chosen: Id;
  onChange: (id: Id) => void;
  /** The chart of the chosen tile. Without it, the period has nothing to show. */
  children: ReactNode;
}

/** The totals of a period. Each one is a button that chooses what the chart below shows. */
export function MetricTiles<Id extends string>({ tiles, previousName, chosen, onChange, children }: MetricTilesProps<Id>) {
  return (
    <section className="surface overflow-hidden" aria-label="Progress">
      <div className="grid grid-cols-2 lg:grid-cols-4" role="group" aria-label="Measure">
        {tiles.map(({ id, label, text, value, before }) => (
          <button
            key={id}
            type="button"
            aria-pressed={chosen === id}
            className={
              chosen === id
                ? 'flex min-w-0 cursor-pointer flex-col border-t-2 border-primary bg-base-200 px-4 pt-3 pb-4 text-left sm:px-5'
                : 'flex min-w-0 cursor-pointer flex-col border-t-2 border-transparent px-4 pt-3 pb-4 text-left hover:bg-base-200/50 sm:px-5'
            }
            onClick={() => onChange(id)}
          >
            <span className="text-sm text-base-content/70">{label}</span>
            <span className="text-xl font-bold break-words sm:text-2xl">{text}</span>
            {before !== undefined && before > 0 && previousName && (
              <span className="text-xs text-base-content/70">{changeText(value, before, previousName)}</span>
            )}
          </button>
        ))}
      </div>
      <div className="relative border-t border-base-300/50 p-4 sm:p-5">
        {children && (
          <PictureButton title={tiles.find(({ id }) => id === chosen)?.label ?? 'Progress'} className="mb-1 flex justify-end sm:absolute sm:top-3 sm:right-3 sm:z-10" />
        )}
        {children || <p className="py-12 text-center text-base-content/70">Nothing to show in this period.</p>}
      </div>
    </section>
  );
}

interface RankedBarsProps {
  /** The largest first. */
  rows: { id: string; label: string; value: number; text: string; color: string }[];
  chosen: string | null;
  onChange: (id: string | null) => void;
}

/** A bar for each part of a total. A press on one chooses it, and a second press takes it back. */
export function RankedBars({ rows, chosen, onChange }: RankedBarsProps) {
  if (!rows.length) return <p className="text-sm text-base-content/70">Nothing to show in this period.</p>;
  return (
    <ul className="space-y-1">
      {rows.map(({ id, label, value, text, color }) => (
        <li key={id}>
          <button
            type="button"
            aria-pressed={chosen === id}
            className={
              chosen === id
                ? '-mx-2 block w-[calc(100%+1rem)] cursor-pointer rounded-field bg-base-200 px-2 py-1.5 text-left'
                : '-mx-2 block w-[calc(100%+1rem)] cursor-pointer rounded-field px-2 py-1.5 text-left hover:bg-base-200/50'
            }
            onClick={() => onChange(chosen === id ? null : id)}
          >
            <span className="flex flex-wrap justify-between gap-x-3 text-sm">
              <span className="font-medium">{label}</span>
              <span className="text-base-content/70 tabular-nums">{text}</span>
            </span>
            <span className="mt-1.5 block h-2 rounded-full bg-base-300" aria-hidden="true">
              <span
                className={chosen && chosen !== id ? 'block h-2 rounded-full opacity-30' : 'block h-2 rounded-full'}
                style={{ width: `${(value / rows[0].value) * 100}%`, backgroundColor: color }}
              />
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/** A bar for each reading speed, in the order of the rows. */
export function SpeedBars({ rows }: { rows: { id: string; label: string; lang?: string; speed: number }[] }) {
  const fastest = Math.max(...rows.map(({ speed }) => speed));
  return (
    <ul className="space-y-3 text-sm">
      {rows.map(({ id, label, lang, speed }) => (
        <li key={id}>
          <p className="flex justify-between gap-3">
            <span className="min-w-0 font-medium break-words tabular-nums" lang={lang}>{label}</span>
            <span className="shrink-0 text-base-content/70 tabular-nums">{numberText(speed)} per hour</span>
          </p>
          <div className="mt-1.5 h-2 rounded-full bg-base-300" aria-hidden="true">
            <div className="h-2 rounded-full bg-primary" style={{ width: `${(speed / fastest) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

interface StackedChartProps {
  label: string;
  labels: string[];
  series: { label: string; color: string; data: number[] }[];
  valueText: (value: number) => string;
  /** The values are minutes, and the axis shows hours. */
  isTime?: boolean;
}

export function StackedChart({ label, labels, series, valueText, isTime = false }: StackedChartProps) {
  const { baseContent, base100 } = useThemeColors(1);
  const { baseContent: gridColor } = useThemeColors(0.16);
  const scale = isTime ? 60 : 1;
  const text = (value: number) => valueText(value * scale);
  const datasets = series.map(({ label: name, color, data }) => ({
    label: name,
    backgroundColor: color,
    // A line in the color of the surface separates the parts.
    borderColor: base100,
    borderWidth: { top: 1 },
    maxBarThickness: 28,
    data: data.map((value) => value / scale),
  }));
  return (
    <div className="h-72 min-w-0" role="img" aria-label={label}>
      <BarChart
        data={{ labels, datasets }}
        valueText={text}
        options={{
          plugins: {
            legend: {
              display: datasets.length > 1,
              align: 'start',
              labels: { usePointStyle: true, pointStyle: 'circle', boxWidth: 8, boxHeight: 8 },
            },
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
                // Nothing has a half, except the time.
                ...(!isTime && { precision: 0 }),
                callback: (value) => {
                  const number = Number(value).toLocaleString(getLocale(), { notation: 'compact', maximumFractionDigits: 2 });
                  return isTime ? `${number} h` : number;
                },
              },
            },
          },
        }}
      />
    </div>
  );
}

/** One main streak, and the streaks of its parts. */
export function StreakCard({ all, parts }: { all: Streak; parts: { id: string; name: string; dot?: ReactNode; streak: Streak }[] }) {
  return (
    <section className="surface min-w-0 space-y-4 p-4 sm:p-5" aria-label="Streaks">
      <h2 className="font-semibold">Streaks</h2>
      <div>
        <p>
          <span className="text-4xl font-bold">{all.current}</span>{' '}
          <span className="text-base-content/70">{plural(all.current, 'day', 'days')} in a row</span>
        </p>
        <p className="text-sm text-base-content/70">
          Longest: {all.longest} {plural(all.longest, 'day', 'days')}
        </p>
      </div>
      {parts.length > 1 && (
        <ul className="divide-y divide-base-300 border-t border-base-300 text-sm">
          {parts.map(({ id, name, dot, streak: { current, longest } }) => (
            <li key={id} className="flex flex-wrap justify-between gap-x-3 py-2.5">
              <span className="flex items-center gap-2 font-medium">
                {dot}
                {name}
              </span>
              <span className="text-base-content/70 tabular-nums">
                {current} {plural(current, 'day', 'days')}, longest {longest}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

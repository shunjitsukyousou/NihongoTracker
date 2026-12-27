import { useThemeColors } from '../../hooks/useThemeColors';
import { minutesText } from '../../stem/labels';
import type { IUserStats } from '../../types';
import { numberText } from '../../utils/numberText';
import { chartBuckets } from '../../utils/period';
import { loggedDays, readingSpeed, speedByDifficulty, summarize, type TypeStats } from '../../utils/statsReport';
import LineChart from '../LineChart';
import SpeedByHour from './SpeedByHour';
import { SpeedBars } from './StatsParts';
import PictureButton from '../PictureButton';

interface StatsReadingProps {
  /** The numbers of the chosen types. */
  stats: TypeStats[];
  speeds: NonNullable<IUserStats['readingSpeedData']>;
  difficulties: NonNullable<IUserStats['readingSpeedByDifficultyData']>;
  from?: string;
  to: string;
  dayCount: number;
  onlyImmersedDays: boolean;
  /** The color of the chosen language. */
  color?: string;
}

export default function StatsReading({ stats, speeds, difficulties, from, to, dayCount, onlyImmersedDays, color }: StatsReadingProps) {
  const { primary } = useThemeColors(1);
  const summary = summarize(stats, dayCount, onlyImmersedDays);
  const speed = readingSpeed(speeds);
  const logged = loggedDays(stats);
  const first = from ?? logged.from;
  const last = logged.to && logged.to > to ? logged.to : to;
  const levels = speedByDifficulty(difficulties);
  const facts = [
    { label: 'Characters', value: numberText(summary.chars) },
    { label: 'Characters per day', value: numberText(summary.averageChars) },
    { label: 'Reading time', value: minutesText(summary.reading) },
    { label: 'Pages', value: numberText(summary.pages) },
  ];
  const line = () => {
    const { buckets, keyOf } = chartBuckets(first!, last);
    const groups = new Map<string, typeof speeds>();
    for (const log of speeds) {
      if (!log.localDate) continue;
      const key = keyOf(log.localDate.dayKey);
      groups.set(key, [...(groups.get(key) ?? []), log]);
    }
    const values = buckets.map(({ key }) => {
      const value = readingSpeed(groups.get(key) ?? []);
      return value === null ? null : Math.round(value);
    });
    return {
      labels: buckets.map((bucket) => bucket.label),
      datasets: [{ label: 'Characters per hour', data: values, borderColor: color ?? primary, backgroundColor: color ?? primary, spanGaps: true }],
    };
  };
  return (
    <div className="space-y-5">
      <section className="surface min-w-0 space-y-5 p-4 sm:p-5" aria-label="Reading speed">
        <div className="flex flex-wrap items-start justify-between gap-x-10 gap-y-4">
          <div className="mr-auto">
            <h2 className="font-semibold">Reading speed</h2>
            <p className="text-3xl font-bold">
              {speed === null ? '-' : numberText(speed)}{' '}
              <span className="text-sm font-normal text-base-content/70">characters per hour</span>
            </p>
          </div>
          <PictureButton title="Reading speed" className="sm:order-last" />
          <dl className="grid grid-cols-2 gap-x-8 gap-y-3 sm:flex sm:flex-wrap">
            {facts.map(({ label, value }) => (
              <div key={label}>
                <dt className="text-sm text-base-content/70">{label}</dt>
                <dd className="text-lg font-semibold">{value}</dd>
              </div>
            ))}
          </dl>
        </div>
        {speed !== null && first ? (
          <div role="img" aria-label="Reading speed over time">
            <LineChart compact data={line()} />
          </div>
        ) : (
          <p className="py-12 text-center text-base-content/70">No log with characters and a time in this period.</p>
        )}
      </section>
      {speed !== null && <SpeedByHour logs={speeds} />}
      {levels.length > 0 && (
        <section className="surface min-w-0 space-y-4 p-4 sm:p-5" aria-label="Speed by Jiten difficulty">
          <div className="flex items-start justify-between gap-3">
            <h2 className="font-semibold">Speed by Jiten difficulty</h2>
            <PictureButton title="Speed by Jiten difficulty" />
          </div>
          <SpeedBars rows={levels.map(({ label, speed }) => ({ id: label, label, speed }))} />
        </section>
      )}
    </div>
  );
}

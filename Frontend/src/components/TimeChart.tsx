import { minutesText } from '../stem/labels';
import { chartBuckets } from '../utils/period';
import { isMobileApp } from '../utils/nativeRuntime';
import BarChart from './BarChart';
import { useThemeColors } from '../hooks/useThemeColors';

export interface TimeSeries {
  label: string;
  color: string;
  days: { day: string; minutes: number }[];
}

/** The time of each day or month, with one color for each part. */
export default function TimeChart({ series, from, to, label }: { series: TimeSeries[]; from: string; to: string; label: string }) {
  const { baseContent } = useThemeColors(1);
  const { baseContent: gridColor } = useThemeColors(0.16);
  const { buckets, keyOf } = chartBuckets(from, to);
  const datasets = series.map(({ label: name, color, days }) => {
    const sums = new Map<string, number>();
    for (const { day, minutes } of days) sums.set(keyOf(day), (sums.get(keyOf(day)) ?? 0) + minutes);
    return { label: name, backgroundColor: color, data: buckets.map(({ key }) => (sums.get(key) ?? 0) / 60) };
  });
  return (
    <div className="h-72 min-w-0" role="img" aria-label={label}>
      <BarChart
        compact={isMobileApp()}
        data={{ labels: buckets.map((bucket) => bucket.label), datasets }}
        options={{
          scales: {
            x: { stacked: true, grid: { display: false }, ticks: { color: baseContent, maxTicksLimit: isMobileApp() ? 5 : 12, maxRotation: 0 } },
            y: {
              stacked: true,
              beginAtZero: true,
              grid: { color: gridColor },
              ticks: { color: baseContent, callback: (value) => `${Number(Number(value).toFixed(2))} h` },
            },
          },
        }}
        valueText={(hours) => minutesText(hours * 60)}
      />
    </div>
  );
}

import { numberText } from '../../utils/numberText';
import { hourText } from '../../utils/bestHours';
import { useThemeColors } from '../../hooks/useThemeColors';
import BarChart from '../BarChart';

const LABELS = Array.from({ length: 24 }, (_, hour) => hour);

interface HourChartProps {
  label: string;
  /** A value for each hour from 0 to 23. Null draws no bar. */
  series: { label: string; color: string; data: (number | null)[] }[];
  valueText?: (value: number) => string;
}

/** Bars for the 24 hours of the day, with the series beside each other. */
export default function HourChart({ label, series, valueText = numberText }: HourChartProps) {
  const { baseContent } = useThemeColors(1);
  const { baseContent: gridColor } = useThemeColors(0.16);
  return (
    <div className="h-72 min-w-0" role="img" aria-label={label}>
      <BarChart
        data={{
          labels: LABELS.map(hourText),
          datasets: series.map(({ label: name, color, data }) => ({
            label: name,
            backgroundColor: color,
            maxBarThickness: 28,
            data: data.map((value) => value ?? 0),
          })),
        }}
        valueText={valueText}
        options={{
          plugins: {
            legend: {
              display: series.length > 1,
              align: 'start',
              labels: { usePointStyle: true, pointStyle: 'circle', boxWidth: 8, boxHeight: 8 },
            },
            tooltip: { filter: ({ dataset, dataIndex }) => series.find(({ label: name }) => name === dataset.label)?.data[dataIndex] !== null },
          },
          scales: {
            x: { grid: { display: false }, ticks: { color: baseContent, maxTicksLimit: 12, maxRotation: 0 } },
            y: {
              beginAtZero: true,
              grid: { color: gridColor },
              ticks: { color: baseContent, maxTicksLimit: 6, callback: (value) => valueText(Number(value)) },
            },
          },
        }}
      />
    </div>
  );
}

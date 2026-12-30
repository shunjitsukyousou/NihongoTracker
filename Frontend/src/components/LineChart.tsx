import { Line } from 'react-chartjs-2';
import {
  CategoryScale,
  Chart as ChartJS,
  ChartData,
  Filler,
  Legend,
  LinearScale,
  LineElement,
  Point,
  PointElement,
  TimeScale,
  Title,
  Tooltip,
} from 'chart.js';
import zoomPlugin from 'chartjs-plugin-zoom';
import { useThemeColors } from '../hooks/useThemeColors';

ChartJS.register(
  CategoryScale,
  LinearScale,
  TimeScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  Filler,
  zoomPlugin
);

function LineChart({
  data,
  compact = false,
  maxLabels = compact ? 4 : 10,
  showsLabel,
  fromZero = false,
  wholeSteps = false,
  valueText,
  tickText,
}: {
  data: ChartData<'line', (number | Point | null)[]>;
  compact?: boolean;
  maxLabels?: number;
  /** Which of the labels can be below the chart. The others show only in the box of a point. */
  showsLabel?: (index: number) => boolean;
  fromZero?: boolean;
  /** For a count, which has no parts. */
  wholeSteps?: boolean;
  /** The text of a value in the box of a point. */
  valueText?: (value: number) => string;
  /** The text of a value beside the chart. */
  tickText?: (value: number) => string;
}) {
  const lineColors = useThemeColors(1);
  const fillColors = useThemeColors(0.16);

  return (
    <div className={compact ? 'relative h-72 w-full min-w-0' : 'relative w-full h-full min-h-[350px]'}>
      {data ? (
        <Line
          tabIndex={0}
          className="rounded-field focus:outline-2 focus:outline-offset-4 focus:outline-base-content/30"
          options={{
            responsive: true,
            maintainAspectRatio: false,
            interaction: { mode: 'index', intersect: false, axis: 'xy' },
            plugins: {
              legend: {
                display: data.datasets.length > 1,
                position: compact ? 'bottom' : 'right',
                labels: {
                  color: lineColors.baseContent,
                  font: { size: 12 },
                  ...(compact && { usePointStyle: true, boxWidth: 8, boxHeight: 8 }),
                },
              },
              ...(valueText && {
                tooltip: { callbacks: { label: ({ dataset, parsed }) => `${dataset.label}: ${valueText(parsed.y ?? 0)}` } },
              }),
              zoom: {
                pan: { enabled: !compact, mode: 'x' },
                zoom: {
                  wheel: { enabled: true },
                  pinch: { enabled: true },
                  mode: 'x',
                  // The wheel scrolls the page until the user presses the chart.
                  onZoomStart: ({ chart, event }) => event.type !== 'wheel' || document.activeElement === chart.canvas,
                  onZoomComplete: ({ chart }) => {
                    chart.update('none');
                  },
                },
              },
            },
            scales: {
              x: {
                title: { display: true, color: lineColors.baseContent },
                grid: { display: false },
                ...(showsLabel && {
                  afterBuildTicks: (axis) => {
                    axis.ticks = axis.ticks.filter(({ value }) => showsLabel(value));
                  },
                }),
                ticks: { color: lineColors.baseContent, maxTicksLimit: maxLabels, ...(compact && { maxRotation: 0 }) },
              },
              y: {
                beginAtZero: fromZero,
                grid: { color: fillColors.baseContent },
                ticks: { color: lineColors.baseContent, ...(wholeSteps && { precision: 0 }), ...(tickText && { callback: (value) => tickText(Number(value)) }) },
              },
            },
            elements: {
              line: { tension: 0.3, borderWidth: 2 },
              point: { radius: 3, hoverRadius: 4 },
            },
          }}
          data={data}
        />
      ) : (
        <div className="alert alert-info">
          <svg
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 24 24"
            className="stroke-current shrink-0 w-6 h-6"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="2"
              d="M13 16h-1v-4h-1m1-4h-.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
            />
          </svg>
          <span>No data available for the selected timeframe.</span>
        </div>
      )}
    </div>
  );
}

export default LineChart;

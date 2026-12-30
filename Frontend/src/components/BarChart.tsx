import { useRef, type KeyboardEvent } from 'react';
import {
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  ChartData,
  ChartOptions,
  Legend,
  LinearScale,
  Title,
  Tooltip,
  TooltipItem,
} from 'chart.js';
import { Bar } from 'react-chartjs-2';
import { useThemeColors } from '../hooks/useThemeColors';

ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  Title,
  Tooltip,
  Legend
);

interface BarChartProps {
  data: ChartData<'bar', number[]>;
  options?: Partial<ChartOptions<'bar'>>;
  compact?: boolean;
  /** The text of a value in the tooltip. */
  valueText?: (value: number) => string;
  /** What the chart shows, for a screen reader. */
  label?: string;
  /** Opens the part at an index, with a press or with the arrow keys and Enter. */
  onOpen?: (index: number) => void;
}

function BarChart({ data, options, compact = false, valueText, label, onOpen }: BarChartProps) {
  const chartRef = useRef<ChartJS<'bar', number[]>>(null);
  const lineColors = useThemeColors(1);
  const fillColors = useThemeColors(0.16);
  const { plugins: pluginOptions, ...otherOptions } = options ?? {};
  const defaultOptions = {
    responsive: true,
    maintainAspectRatio: false,
    interaction: { mode: 'index' as const, intersect: false },
    plugins: {
      ...pluginOptions,
      legend: {
        ...pluginOptions?.legend,
        position: compact ? 'bottom' as const : pluginOptions?.legend?.position ?? 'top' as const,
        labels: {
          color: lineColors.baseContent,
          font: { size: 12 },
          ...pluginOptions?.legend?.labels,
          ...(compact && { usePointStyle: true, boxWidth: 8, boxHeight: 8 }),
        },
      },
      tooltip: {
        ...pluginOptions?.tooltip,
        callbacks: {
          ...pluginOptions?.tooltip?.callbacks,
          label: (context: TooltipItem<'bar'>) => {
            const label = context.dataset.label || '';
            const value = context.parsed.y;
            return `${label}: ${valueText ? valueText(value ?? 0) : (value?.toLocaleString() ?? 0)}`;
          },
        },
      },
    },
    scales: {
      y: {
        beginAtZero: true,
        title: {
          display: true,
        },
        grid: { color: fillColors.baseContent },
        ticks: { color: lineColors.baseContent },
      },
      x: {
        title: {
          display: true,
        },
        grid: { display: false },
        ticks: { color: lineColors.baseContent, ...(compact && { maxTicksLimit: 4, maxRotation: 0 }) },
      },
    },
    ...(onOpen && {
      onClick: (_: unknown, elements: { index: number }[]) => elements[0] && onOpen(elements[0].index),
    }),
    ...otherOptions,
  };

  const moveWithKeys = (event: KeyboardEvent) => {
    const chart = chartRef.current;
    if (!chart || !onOpen) return;
    const active = chart.getActiveElements()[0]?.index;
    if (event.key === 'Enter') {
      if (active !== undefined) onOpen(active);
      return;
    }
    const last = (data.labels?.length ?? 0) - 1;
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (!step || last < 0) return;
    event.preventDefault();
    const index = active === undefined ? (step > 0 ? 0 : last) : Math.min(last, Math.max(0, active + step));
    const elements = data.datasets.map((_, datasetIndex) => ({ datasetIndex, index }));
    chart.setActiveElements(elements);
    chart.tooltip?.setActiveElements(elements, { x: 0, y: 0 });
    chart.update('none');
  };

  return (
    <Bar
      ref={chartRef}
      options={defaultOptions}
      data={data}
      aria-label={label}
      {...(onOpen && {
        tabIndex: 0,
        onKeyDown: moveWithKeys,
        className: 'cursor-pointer rounded-field focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-base-content/30',
      })}
    />
  );
}

export default BarChart;

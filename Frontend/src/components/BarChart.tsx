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
}

function BarChart({ data, options, compact = false, valueText }: BarChartProps) {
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
    ...otherOptions,
  };

  return <Bar options={defaultOptions} data={data} />;
}

export default BarChart;

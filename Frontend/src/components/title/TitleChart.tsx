import { useState } from 'react';
import { ChartColumn } from 'lucide-react';
import { useLanguageColor } from '../../hooks/useLanguageColor';
import { useThemeColors } from '../../hooks/useThemeColors';
import { useTimezone } from '../../hooks/useTimezone';
import { minutesText } from '../../stem/labels';
import { addDays } from '../../stem/studyDays';
import { useUserDataStore } from '../../store/userData';
import type { ILog, IMediaDocument } from '../../types';
import { languageName } from '../../utils/immersionLanguages';
import { dayText, rangeText } from '../../utils/period';
import { plural } from '../../utils/plural';
import { passName, repeatWords } from '../../utils/repeats';
import { bucketSums, runningTotal, titleBuckets, titleChart, type TitleBucket, type TitleMeasure, type TitlePass } from '../../utils/titleChart';
import { numberWithCommas } from '../../utils/utils';
import BarChart from '../BarChart';
import LineChart from '../LineChart';
import PictureButton from '../PictureButton';
import Button from '../ui/Button';

type View = 'amount' | 'progress';

const VIEWS: [View, string][] = [['amount', 'Amount'], ['progress', 'Progress']];
const MEASURE_NAMES: Record<TitleMeasure, string> = { chars: 'Characters', episodes: 'Episodes', pages: 'Pages', time: 'Time', xp: 'XP' };
/** Below this part of the length, the line of the length makes the line of the progress flat. */
const LEAST_PROGRESS = 0.2;

const compact = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 });
const tickText = (measure: TitleMeasure, value: number) => (measure === 'time' ? `${Number(value.toFixed(2))} h` : compact.format(value));

function valueText(measure: TitleMeasure, value: number) {
  if (measure === 'time') return minutesText(value * 60);
  return numberWithCommas(Math.round(value));
}

function Choice<T extends string>({ label, options, value, onChange }: { label: string; options: [T, string][]; value: T; onChange: (value: T) => void }) {
  return (
    <div className="join" role="group" aria-label={label}>
      {options.map(([option, name]) => (
        <button
          key={option}
          type="button"
          aria-pressed={option === value}
          className={option === value ? 'join-item btn btn-primary btn-sm' : 'join-item btn btn-outline btn-sm'}
          onClick={() => onChange(option)}
        >
          {name}
        </button>
      ))}
    </div>
  );
}

interface TitleChartProps {
  logs: ILog[];
  type: IMediaDocument['type'];
  /** The length of the title. 0 when nobody knows it. */
  length: { chars: number; episodes: number };
}

/** How much of a title each day, week, or month had, or how the total grew. One day alone needs no chart. */
export default function TitleChart({ logs, type, length }: TitleChartProps) {
  const { timezone, dayStartHour } = useTimezone();
  const weekStartsOn = useUserDataStore((state) => state.user?.settings?.weekStartsOn ?? 1);
  const { primary, accent, baseContent } = useThemeColors(1);
  const { baseContent: muted } = useThemeColors(0.5);
  const { baseContent: gridColor } = useThemeColors(0.16);
  const languageColor = useLanguageColor();
  const [chosenView, setChosenView] = useState<View>();
  const [chosenMeasure, setChosenMeasure] = useState<TitleMeasure>();
  const [opened, setOpened] = useState<TitleBucket>();
  const chart = titleChart(logs, { timezone, dayStartHour, weekStartsOn });
  if (!chart || chart.days.length < 2) return null;

  const { passes, measures, undated } = chart;
  const measure = chosenMeasure && measures.includes(chosenMeasure) ? chosenMeasure : chart.usual;
  const whole = { from: chart.from, to: chart.to };
  // The calendar below lists the amounts of the days already, so a short title starts with its progress.
  const view = chosenView ?? (titleBuckets(whole, { weekStartsOn }).unit === 'day' ? 'progress' : 'amount');
  const part = view === 'amount' ? opened : undefined;
  const range = part?.range ?? whole;
  const parts = titleBuckets(range, { weekStartsOn });
  const canOpen = view === 'amount' && parts.unit !== 'day';
  const isRepeated = passes.some(({ pass }) => pass > 1);
  const words = repeatWords(type);
  const languages = [...new Set(passes.flatMap(({ language }) => language ?? []))];
  const colorOf = ({ pass, language }: TitlePass) => (language ? languageColor(language) : pass > 1 ? accent : primary);
  // With more languages, the color shows the language, so each repeat has a dashed line.
  const isDashed = ({ pass, language }: TitlePass) => pass > (language ? 1 : 2);
  const measureName = MEASURE_NAMES[measure];
  const heading = view === 'amount' ? `${measureName} per ${parts.unit}` : `${measureName} in total`;
  const text = `${heading}, ${rangeText(range, range.to)}`;

  const chooseView = (next: View) => {
    setChosenView(next);
    setOpened(undefined);
  };

  const bars = () => {
    const sumsOf = (isShown: (pass: TitlePass) => boolean) =>
      bucketSums(passes.filter(isShown).flatMap(({ days }) => days), measure, parts);
    const series = languages.length
      ? languages.map((code) => ({ label: languageName(code), backgroundColor: languageColor(code), data: sumsOf(({ language }) => language === code) }))
      : [
          { label: isRepeated ? words.first : measureName, backgroundColor: primary, data: sumsOf(({ pass }) => pass === 1) },
          ...(isRepeated ? [{ label: words.done, backgroundColor: accent, data: sumsOf(({ pass }) => pass > 1) }] : []),
        ];
    const look = { maxBarThickness: 24, borderRadius: 4 };
    return (
      <div className="h-72 min-w-0">
        <BarChart
          data={{
            labels: parts.buckets.map(({ label }) => label),
            datasets: series.map((one) => ({ ...look, ...one })),
          }}
          compact
          label={text}
          valueText={(value) => valueText(measure, value)}
          onOpen={canOpen ? (index) => series.some(({ data }) => data[index] > 0) && setOpened(parts.buckets[index]) : undefined}
          options={{
            plugins: {
              legend: { display: series.length > 1 },
              tooltip: { callbacks: { title: ([item]) => parts.buckets[item.dataIndex].name } },
            },
            scales: {
              x: { stacked: true, grid: { display: false }, ticks: { color: baseContent, maxTicksLimit: 12, maxRotation: 0 } },
              y: {
                stacked: true,
                beginAtZero: true,
                grid: { color: gridColor },
                ticks: { color: baseContent, maxTicksLimit: 6, precision: measure === 'time' ? undefined : 0, callback: (value) => tickText(measure, Number(value)) },
              },
            },
          }}
        />
      </div>
    );
  };

  const lines = () => {
    const totals = passes.map((pass) => ({ pass, values: runningTotal(pass.days, measure, whole) }));
    const highest = Math.max(...totals.flatMap(({ values }) => values.map((value) => value ?? 0)));
    const goal = measure === 'chars' || measure === 'episodes' ? length[measure] : 0;
    const showsGoal = goal > 0 && highest >= goal * LEAST_PROGRESS;
    const names = totals[0].values.map((_, index) => dayText(addDays(whole.from, index)));
    return (
      <div role="img" aria-label={text}>
        <LineChart
          compact
          fromZero
          wholeSteps={measure !== 'time'}
          maxLabels={8}
          valueText={(value) => valueText(measure, value)}
          tickText={(value) => tickText(measure, value)}
          data={{
            labels: names,
            datasets: [
              ...totals.map(({ pass, values }) => ({
                label: isRepeated || languages.length ? passName(type, pass.pass, pass.language) : measureName,
                data: values,
                borderColor: colorOf(pass),
                backgroundColor: colorOf(pass),
                borderDash: isDashed(pass) ? [6, 4] : undefined,
                // A pass of one day has no line, so it needs its point.
                pointRadius: values.filter((value) => value !== null).length > 1 ? 0 : 4,
                pointHitRadius: 12,
                tension: 0,
              })),
              ...(showsGoal
                ? [{ label: 'Length', data: names.map(() => goal), borderColor: muted, backgroundColor: muted, borderDash: [2, 4], pointRadius: 0, tension: 0 }]
                : []),
            ],
          }}
        />
      </div>
    );
  };

  return (
    <section className="card surface" aria-label="Activity Chart">
      <div className="card-body">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <h2 className="card-title text-xl flex items-center gap-2">
            <ChartColumn className="w-5 h-5" />
            Activity Chart
          </h2>
          <div className="flex flex-wrap items-center gap-2 sm:gap-3" data-no-picture>
            <Choice label="View" options={VIEWS} value={view} onChange={chooseView} />
            {measures.length > 1 && (
              <Choice
                label="Measure"
                options={measures.map((name): [TitleMeasure, string] => [name, MEASURE_NAMES[name]])}
                value={measure}
                onChange={setChosenMeasure}
              />
            )}
            <PictureButton title="Activity Chart" />
          </div>
        </div>
        <div className="flex min-h-8 flex-wrap items-center gap-x-3 gap-y-1">
          <p className="text-sm text-base-content/70">{text}</p>
          {part && (
            <Button size="sm" appearance="ghost" onClick={() => setOpened(undefined)}>
              Show all
            </Button>
          )}
        </div>
        {view === 'amount' ? bars() : lines()}
        {undated > 0 && (
          <p className="text-xs text-base-content/70">{`${undated} ${plural(undated, 'log has', 'logs have')} no date`}</p>
        )}
      </div>
    </section>
  );
}

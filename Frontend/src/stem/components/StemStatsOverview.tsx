import { useState } from 'react';
import { MetricTiles, RankedBars, StackedChart, StatsCard, StatsFacts, StreakCard } from '../../components/stats/StatsParts';
import PersonalRecords from '../../components/stats/PersonalRecords';
import { useStudy } from '../../hooks/useStudy';
import { useThemeColors } from '../../hooks/useThemeColors';
import { numberText } from '../../utils/numberText';
import { chartBuckets, countDays } from '../../utils/period';
import { hoursText } from '../../utils/statsText';
import { minutesText, partText } from '../labels';
import { METRICS, metricTotal, rankSubjects, type StemMetric } from '../statsReport';
import type { TopicTree } from '../topicTree';
import type { StatsDay, StatsTotals, StemStats } from '../types';

const valueText = (metric: StemMetric, value: number) => (metric === 'time' ? hoursText(value) : numberText(value));

interface StemStatsOverviewProps {
  stats: StemStats;
  /** The totals of the period before. */
  previous?: { totals: StatsTotals; name: string };
  tree: TopicTree;
  from: string;
  to: string;
  /** The topic of the filter, which a press on a subject changes. */
  topic: string | null;
  onTopic: (id: string | null) => void;
}

export default function StemStatsOverview({ stats, previous, tree, from, to, topic, onTopic }: StemStatsOverviewProps) {
  const [metric, setMetric] = useState<StemMetric>('time');
  const { primary } = useThemeColors(1);
  const { totals, days } = stats;
  const { label } = METRICS.find(({ id }) => id === metric)!;
  const subjects = tree.below(null).map(({ _id: id, name }) => ({ id, name, color: tree.color(id) ?? primary }));
  const rows = rankSubjects(stats, metric, subjects.map(({ id }) => id));
  const dayCount = countDays(from, to);
  const studied = days.filter(({ minutes }) => minutes > 0).length;
  const facts = [
    { label: 'Daily average', value: minutesText(totals.minutes / Math.max(1, dayCount)) },
    { label: 'Days with study', value: `${numberText(studied)} of ${numberText(dayCount)}` },
    { label: 'Logs', value: numberText(totals.logs) },
    { label: 'Exercises per hour', value: totals.exercisesPerHour === null ? '-' : String(Number(totals.exercisesPerHour.toFixed(1))) },
  ];
  return (
    <div className="space-y-5">
      <MetricTiles
        tiles={METRICS.map(({ id, label: name }) => {
          const value = metricTotal(totals, id);
          return { id, label: name, value, text: valueText(id, value), before: previous && metricTotal(previous.totals, id) };
        })}
        previousName={previous?.name}
        chosen={metric}
        onChange={setMetric}
      >
        {metricTotal(totals, metric) > 0 && (
          <MetricChart metric={metric} label={`${label} by day`} days={days} subjects={subjects} from={from} to={to} />
        )}
      </MetricTiles>

      <div className="grid min-w-0 gap-5 lg:grid-cols-3">
        <StatsCard isChart title={`${label} by subject`}>
          <RankedBars
            rows={rows.map(({ id, value, note }) => {
              const subject = subjects.find((other) => other.id === id)!;
              return { id, label: subject.name, color: subject.color, value, text: `${valueText(metric, value)}${note && `, ${note}`}` };
            })}
            chosen={rows.some(({ id }) => id === topic) ? topic : null}
            onChange={onTopic}
          />
        </StatsCard>
        <div className="flex min-w-0 flex-col gap-5">
          <StatsCard isChart title="Right answers">
            <Share name="First try" right={totals.right} all={totals.exercises} />
            <Share name="Reviews" right={totals.reviewsRight} all={totals.reviews} />
          </StatsCard>
          <StatsCard title="In this period" className="flex-1">
            <StatsFacts facts={facts} />
          </StatsCard>
        </div>
        <Streaks tree={tree} />
      </div>
      {!topic && <PersonalRecords side="stem" />}
    </div>
  );
}

function Share({ name, right, all }: { name: string; right: number; all: number }) {
  return (
    <div>
      <p className="flex flex-wrap justify-between gap-x-3 text-sm">
        <span className="font-medium">{name}</span>
        <span className="text-base-content/70 tabular-nums">
          {all ? `${numberText(right)} of ${numberText(all)}, ${partText(right, all)}` : '-'}
        </span>
      </p>
      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-base-300" aria-hidden="true">
        <div className="h-full rounded-full bg-success" style={{ width: `${all ? (right / all) * 100 : 0}%` }} />
      </div>
    </div>
  );
}

/** The streak of STEM and of each subject. A filter or a period does not change them. */
function Streaks({ tree }: { tree: TopicTree }) {
  const { data } = useStudy();
  if (!data || !data.streaks.stem.longest) return null;
  const { stem, bySubject } = data.streaks;
  const parts = tree.below(null).filter(({ _id: id }) => bySubject[id]);
  return <StreakCard all={stem} parts={parts.map(({ _id: id, name }) => ({ id, name, streak: bySubject[id] }))} />;
}

interface MetricChartProps {
  metric: StemMetric;
  label: string;
  days: StatsDay[];
  subjects: { id: string; name: string; color: string }[];
  from: string;
  to: string;
}

/** Time and XP split between the subjects. Exercises and reviews split into right and wrong. */
function MetricChart({ metric, label, days, subjects, from, to }: MetricChartProps) {
  const { success, error } = useThemeColors(1);
  const { buckets, keyOf } = chartBuckets(from, to);
  const line = (name: string, color: string, valueOf: (day: StatsDay) => number) => {
    const sums = new Map<string, number>();
    for (const day of days) sums.set(keyOf(day.day), (sums.get(keyOf(day.day)) ?? 0) + valueOf(day));
    return { label: name, color, data: buckets.map(({ key }) => sums.get(key) ?? 0) };
  };
  const answers = (all: 'exercises' | 'reviews', right: 'right' | 'reviewsRight') => [
    line('Right', success, (day) => day[right]),
    line('Wrong', error, (day) => day[all] - day[right]),
  ];
  const bySubject = (field: 'subjects' | 'subjectXp') =>
    subjects.map(({ id, name, color }) => line(name, color, (day) => day[field][id] ?? 0));
  const series = {
    time: () => bySubject('subjects'),
    xp: () => bySubject('subjectXp'),
    exercises: () => answers('exercises', 'right'),
    reviews: () => answers('reviews', 'reviewsRight'),
  }[metric]();
  return (
    <StackedChart
      label={label}
      labels={buckets.map((bucket) => bucket.label)}
      series={series.filter(({ data }) => data.some((value) => value > 0))}
      valueText={(value) => valueText(metric, value)}
      isTime={metric === 'time'}
    />
  );
}

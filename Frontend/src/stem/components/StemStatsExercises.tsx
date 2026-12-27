import type { StemStatsFilter } from '../../api/stemApi';
import BarChart from '../../components/BarChart';
import LineChart from '../../components/LineChart';
import { StatsCard } from '../../components/stats/StatsParts';
import { useThemeColors } from '../../hooks/useThemeColors';
import { numberText } from '../../utils/numberText';
import { chartBuckets } from '../../utils/period';
import { plural } from '../../utils/plural';
import { CAUSE_LABELS, exerciseName, exercisePlace, minutesText, partText } from '../labels';
import type { CauseStats, StatsDay, StemStats } from '../types';
import RightByHour from './RightByHour';
import StemStatsTable from './StemStatsTable';
import PictureButton from '../../components/PictureButton';

interface StemStatsExercisesProps {
  stats: StemStats;
  from: string;
  to: string;
  filter: StemStatsFilter;
}

/** How the exercises went, and what to practice again. */
export default function StemStatsExercises({ stats, from, to, filter }: StemStatsExercisesProps) {
  const { totals, days, due, weakSections, hardest, causes } = stats;
  const { primary } = useThemeColors(1);
  const facts = [
    { label: 'New exercises', value: numberText(totals.exercises) },
    { label: 'Right in reviews', value: partText(totals.reviewsRight, totals.reviews) },
    { label: 'Reviews', value: numberText(totals.reviews) },
    { label: 'Exercises per hour', value: totals.exercisesPerHour === null ? '-' : String(Number(totals.exercisesPerHour.toFixed(1))) },
  ];
  return (
    <div className="space-y-5">
      <section className="surface min-w-0 space-y-5 p-4 sm:p-5" aria-label="Right answers">
        <div className="flex flex-wrap items-start justify-between gap-x-10 gap-y-4">
          <div className="mr-auto">
            <h2 className="font-semibold">Right answers</h2>
            <p className="text-3xl font-bold">
              {partText(totals.right, totals.exercises)}{' '}
              <span className="text-sm font-normal text-base-content/70">right on the first try</span>
            </p>
          </div>
          <PictureButton title="Right answers" className="sm:order-last" />
          <dl className="grid grid-cols-2 gap-x-8 gap-y-3 sm:flex sm:flex-wrap">
            {facts.map(({ label, value }) => (
              <div key={label}>
                <dt className="text-sm text-base-content/70">{label}</dt>
                <dd className="text-lg font-semibold">{value}</dd>
              </div>
            ))}
          </dl>
        </div>
        {totals.exercises + totals.reviews > 0 ? (
          <AccuracyChart days={days} from={from} to={to} />
        ) : (
          <p className="py-12 text-center text-base-content/70">No exercises in this period.</p>
        )}
      </section>
      <RightByHour filter={filter} />
      <div className="grid min-w-0 items-start gap-5 lg:grid-cols-2">
        {due.some(({ count }) => count > 0) && (
          <StatsCard isChart title="Reviews due in the next 30 days">
            <div className="h-72 min-w-0" role="img" aria-label="Reviews due in the next 30 days">
              <BarChart
                compact
                data={{
                  labels: chartBuckets(due[0].day, due[due.length - 1].day).buckets.map((bucket) => bucket.label),
                  datasets: [{ label: 'Reviews', data: due.map(({ count }) => count), backgroundColor: primary }],
                }}
                options={{ plugins: { legend: { display: false } } }}
              />
            </div>
          </StatsCard>
        )}
        <Causes causes={causes} />
        <StemStatsTable
          title="Hardest sections"
          rows={weakSections.map((section) => ({
            id: section._id,
            to: `/stem/resources/${section.resourceId}`,
            name: section.name,
            facts: [section.resourceTitle, `${section.right} of ${section.exercises} right first try`],
          }))}
        />
        <StemStatsTable
          title="Most often wrong"
          rows={hardest.map(({ wrong, exercise }) => ({
            id: exercise._id,
            to: `/stem/exercises/${exercise._id}`,
            name: exerciseName(exercise.where),
            facts: [exercisePlace(exercise), `wrong ${wrong} times`],
          }))}
        />
      </div>
    </div>
  );
}

/** The part of right first tries and of right reviews. A bucket without tries has no point. */
function AccuracyChart({ days, from, to }: { days: StatsDay[]; from: string; to: string }) {
  const { primary, secondary } = useThemeColors(1);
  const { buckets, keyOf } = chartBuckets(from, to);
  const line = (right: 'right' | 'reviewsRight', all: 'exercises' | 'reviews') =>
    buckets.map(({ key }) => {
      const own = days.filter(({ day }) => keyOf(day) === key);
      const count = own.reduce((sum, day) => sum + day[all], 0);
      return count ? Math.round((own.reduce((sum, day) => sum + day[right], 0) / count) * 100) : null;
    });
  const style = (color: string) => ({ borderColor: color, backgroundColor: color, spanGaps: true });
  return (
    <div role="img" aria-label="Right answers over time">
      <LineChart
        compact
        data={{
          labels: buckets.map((bucket) => bucket.label),
          datasets: [
            { label: 'First try (%)', data: line('right', 'exercises'), ...style(primary) },
            { label: 'Reviews (%)', data: line('reviewsRight', 'reviews'), ...style(secondary) },
          ],
        }}
      />
    </div>
  );
}

/** The wrong tries by their reason, with the part of the marked ones that each reason has. */
function Causes({ causes }: { causes: CauseStats[] }) {
  const marked = causes.filter(({ cause }) => cause);
  const all = marked.reduce((sum, { wrong }) => sum + wrong, 0);
  if (!all) return null;
  const unmarked = causes.find(({ cause }) => !cause)?.wrong ?? 0;
  return (
    <StatsCard isChart title="Why it went wrong">
      <ul className="space-y-3">
        {marked.map(({ cause, wrong, minutes }) => (
          <li key={cause} className="space-y-1">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
              <span className="font-medium">{CAUSE_LABELS[cause!] ?? cause}</span>
              <span className="text-xs text-base-content/70 tabular-nums">
                {[`${wrong} ${plural(wrong, 'try', 'tries')}`, partText(wrong, all), minutes > 0 && minutesText(minutes)]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            </div>
            <progress className="progress progress-error w-full" value={wrong} max={all} aria-hidden="true" />
          </li>
        ))}
      </ul>
      {unmarked > 0 && (
        <p className="text-xs text-base-content/70">
          {unmarked} wrong {plural(unmarked, 'try has', 'tries have')} no reason yet.
        </p>
      )}
    </StatsCard>
  );
}

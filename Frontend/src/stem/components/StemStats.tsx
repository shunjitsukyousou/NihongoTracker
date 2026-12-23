import { useState, type ReactNode } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { getStemStatsFn } from '../../api/stemApi';
import BarChart from '../../components/BarChart';
import LineChart from '../../components/LineChart';
import PeriodPicker from '../../components/PeriodPicker';
import StreakList from '../../components/StreakList';
import TimeChart from '../../components/TimeChart';
import Button from '../../components/ui/Button';
import { BTN } from '../../components/ui/buttons';
import DropdownSelect from '../../components/ui/DropdownSelect';
import QueryError from '../../components/ui/QueryError';
import { PageLoader } from '../../components/ui/Spinner';
import { useDateFormatting } from '../../hooks/useDateFormatting';
import { usePeriod } from '../../hooks/usePeriod';
import { useStudy } from '../../hooks/useStudy';
import { useThemeColors } from '../../hooks/useThemeColors';
import { numberText } from '../../utils/numberText';
import { chartBuckets, type DayRange } from '../../utils/period';
import { plural } from '../../utils/plural';
import { zonedDayTimeToUtc } from '../../utils/timezone';
import { accuracyText, CAUSE_LABELS, exerciseName, exercisePlace, KIND_LABELS, minutesText } from '../labels';
import { stemKeys } from '../queryKeys';
import { useStemResources, useStemTopics } from '../queries';
import type { TopicTree } from '../topicTree';
import { RESOURCE_KINDS, type CauseStats, type StatsDay, type StemStats as Stats, type StemTopic, type TopicStats } from '../types';
import { useAddressFilters } from '../useAddressFilters';
import StemInsights from './StemInsights';
import TopicDot from './TopicDot';
import TopicFilter from './TopicFilter';

const SHOWN_ROWS = 8;
const partText = (part: number, all: number) => accuracyText({ tried: all, right: part }) ?? '-';

/** The STEM statistics, and the insights. The address has the open part, as for the languages. */
export default function StemStats({ hasPeriod = true }: { hasPeriod?: boolean }) {
  const { params, set } = useAddressFilters();
  const isInsights = params.get('tab') === 'insights';
  return (
    <div className="space-y-6">
      <div className="join" role="group" aria-label="Part of the statistics">
        {[false, true].map((insights) => (
          <button
            key={String(insights)}
            type="button"
            aria-pressed={insights === isInsights}
            className={insights === isInsights ? BTN.segmentActive : BTN.segment}
            onClick={() => set('tab', insights ? 'insights' : null)}
          >
            {insights ? 'Insights' : 'Overview'}
          </button>
        ))}
      </div>
      {isInsights ? <StemInsights /> : <Overview hasPeriod={hasPeriod} />}
    </div>
  );
}

/** The numbers of a period, with filters in the address. */
function Overview({ hasPeriod }: { hasPeriod: boolean }) {
  const { today, period, range, requested, typed, setPeriod } = usePeriod();
  const { params, set } = useAddressFilters();
  const { data: resources = [] } = useStemResources();
  const { tree } = useStemTopics();
  const filter = {
    ...requested,
    topic: params.get('topic') ?? undefined,
    resource: params.get('resource') ?? undefined,
    kind: params.get('kind') ?? undefined,
  };
  const { data, isError, error, isFetching, refetch } = useQuery({
    queryKey: stemKeys.stats(filter),
    queryFn: () => getStemStatsFn(filter),
    placeholderData: keepPreviousData,
  });
  const width = 'max-w-56';
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        {hasPeriod && <PeriodPicker period={period} range={typed} onChange={setPeriod} />}
        <DropdownSelect
          aria-label="Resource"
          className={width}
          value={filter.resource ?? ''}
          onChange={(event) => set('resource', event.target.value || null)}
        >
          <option value="">All resources</option>
          {resources.map((resource) => (
            <option key={resource._id} value={resource._id}>
              {resource.title}
            </option>
          ))}
        </DropdownSelect>
        <DropdownSelect
          aria-label="Kind of resource"
          className={width}
          value={filter.kind ?? ''}
          onChange={(event) => set('kind', event.target.value || null)}
        >
          <option value="">All kinds</option>
          {RESOURCE_KINDS.map((kind) => (
            <option key={kind} value={kind}>
              {KIND_LABELS[kind]}
            </option>
          ))}
        </DropdownSelect>
        <TopicFilter topic={filter.topic ?? null} tree={tree} onChange={(id) => set('topic', id)} />
      </div>
      {data ? (
        <Report stats={data} tree={tree} range={range} today={today} />
      ) : isError ? (
        <QueryError error={error} onRetry={() => void refetch()} retrying={isFetching} />
      ) : (
        <PageLoader />
      )}
    </div>
  );
}

function Report({ stats, tree, range, today }: { stats: Stats; tree: TopicTree; range: DayRange; today: string }) {
  const { totals, days, due, resources, weakSections, hardest, causes, neglected } = stats;
  const { formatDateOnly, timezone } = useDateFormatting();
  const { primary } = useThemeColors(1);
  const cards = [
    { label: 'Time', value: minutesText(totals.minutes) },
    { label: 'New exercises', value: numberText(totals.exercises) },
    { label: 'Right first try', value: partText(totals.right, totals.exercises) },
    { label: 'Exercises per hour', value: totals.exercisesPerHour === null ? '-' : String(Number(totals.exercisesPerHour.toFixed(1))) },
    { label: 'Reviews', value: numberText(totals.reviews) },
    { label: 'Right in reviews', value: partText(totals.reviewsRight, totals.reviews) },
  ];
  const [from, to] = [range.from || days[0]?.day || today, range.to || today];
  const subjects = tree.below(null).filter(({ _id: id }) => days.some((day) => day.subjects[id]));
  return (
    <div className="space-y-6">
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {cards.map(({ label, value }) => (
          <div key={label} className="surface min-w-0 p-4">
            <dt className="text-xs text-base-content/70">{label}</dt>
            <dd className="text-xl font-bold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <Streaks tree={tree} />

      {days.length === 0 && (
        <p className="surface px-4 py-10 text-center text-base-content/70">No study in this period.</p>
      )}
      <div className="grid min-w-0 gap-6 lg:grid-cols-2">
        {totals.minutes > 0 && (
          <Box title="Time by subject">
            <TimeChart
              label="Time by subject"
              from={from}
              to={to}
              series={subjects.map(({ _id: id, name }) => ({
                label: name,
                color: tree.color(id) ?? primary,
                days: days.map((day) => ({ day: day.day, minutes: day.subjects[id] ?? 0 })),
              }))}
            />
          </Box>
        )}
        {totals.exercises + totals.reviews > 0 && (
          <Box title="Right answers over time">
            <AccuracyChart days={days} from={from} to={to} />
          </Box>
        )}
        {due.some(({ count }) => count > 0) && (
          <Box title="Reviews due in the next 30 days">
            <div className="h-72 min-w-0" role="img" aria-label="Reviews due in the next 30 days">
              <BarChart
                data={{
                  labels: chartBuckets(due[0].day, due[due.length - 1].day).buckets.map((bucket) => bucket.label),
                  datasets: [{ label: 'Reviews', data: due.map(({ count }) => count), backgroundColor: primary }],
                }}
              />
            </div>
          </Box>
        )}
      </div>

      <TopicTable topics={stats.topics} tree={tree} />
      <div className="grid min-w-0 items-start gap-6 lg:grid-cols-2">
        <Table
          title="Resources"
          rows={resources.map((resource) => ({
            id: resource._id,
            to: `/stem/resources/${resource._id}`,
            name: resource.title,
            facts: [
              resource.minutes > 0 && minutesText(resource.minutes),
              resource.pages > 0 && `${numberText(resource.pages)} ${plural(resource.pages, 'page', 'pages')}`,
              resource.pagesPerHour !== null && `${Number(resource.pagesPerHour.toFixed(1))} pages per hour`,
              resource.exercises > 0 && `${resource.exercises} new exercises, ${partText(resource.right, resource.exercises)} right`,
              resource.sections > 0 && `${resource.sectionsDone} of ${resource.sections} sections done`,
            ],
          }))}
        />
        <Causes causes={causes} />
        <Table
          title="Hardest sections"
          rows={weakSections.map((section) => ({
            id: section._id,
            to: `/stem/resources/${section.resourceId}`,
            name: section.name,
            facts: [section.resourceTitle, `${section.right} of ${section.exercises} right first try`],
          }))}
        />
        <Table
          title="Most often wrong"
          rows={hardest.map(({ wrong, exercise }) => ({
            id: exercise._id,
            to: `/stem/exercises/${exercise._id}`,
            name: exerciseName(exercise.where),
            facts: [exercisePlace(exercise), `wrong ${wrong} times`],
          }))}
        />
        <Table
          title="No study in the last 30 days"
          rows={neglected.map(({ _id: id, lastDay }) => ({
            id,
            to: `/stem/topics/${id}`,
            name: tree.paths(id)[0]?.join(' › ') ?? '',
            facts: [`last: ${formatDateOnly(zonedDayTimeToUtc(lastDay, '12:00', timezone))}`],
          }))}
        />
      </div>
    </div>
  );
}

function Box({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="surface min-w-0 space-y-3 p-4 sm:p-5" aria-label={title}>
      <h2 className="font-semibold">{title}</h2>
      {children}
    </section>
  );
}

/** The streak of STEM and of each subject. A filter or a period does not change them. */
function Streaks({ tree }: { tree: TopicTree }) {
  const { data } = useStudy();
  if (!data || !data.streaks.stem.longest) return null;
  const { stem, bySubject } = data.streaks;
  const rows = [
    { id: 'stem', name: 'STEM', streak: stem },
    ...tree.below(null).filter(({ _id: id }) => bySubject[id]).map(({ _id: id, name }) => ({ id, name, streak: bySubject[id] })),
  ];
  return (
    <Box title="Streaks">
      <StreakList rows={rows} />
    </Box>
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
    <Box title="Why it went wrong">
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
    </Box>
  );
}

const INDENT = ['pl-0', 'pl-5', 'pl-10'];

/** The part of the topic tree that has study in the period. */
function TopicTable({ topics, tree }: { topics: TopicStats[]; tree: TopicTree }) {
  const [showAll, setShowAll] = useState(false);
  const stats = new Map(topics.map((topic) => [topic._id, topic]));
  const visit = (parent: string | null, depth: number, path: string): { topic: StemTopic; depth: number; key: string }[] =>
    tree
      .below(parent)
      .filter(({ _id: id }) => stats.has(id))
      .flatMap((topic) => {
        const key = `${path}/${topic._id}`;
        return [{ topic, depth, key }, ...visit(topic._id, depth + 1, key)];
      });
  const rows = visit(null, 0, '');
  if (!rows.length) return null;
  // The fields come first. The topics below them show after a press.
  const shown = showAll ? rows : rows.filter(({ depth }) => depth < 2);
  return (
    <Box title="Topics">
      <ul className="divide-y divide-base-300/60">
        <li aria-hidden="true" className="hidden gap-3 py-2 text-xs font-semibold text-base-content/70 sm:flex">
          <span className="flex-1">Topic</span>
          {['Time', 'New exercises', 'Right first try', 'Reviews', 'XP'].map((name) => (
            <span key={name} className="w-24 text-right">
              {name}
            </span>
          ))}
        </li>
        {shown.map(({ topic, depth, key }) => {
          const { minutes, exercises, right, reviews, xp } = stats.get(topic._id)!;
          const values = [
            { text: minutes ? minutesText(minutes) : null, unit: '' },
            { text: exercises ? numberText(exercises) : null, unit: ' new exercises' },
            { text: exercises ? partText(right, exercises) : null, unit: ' right' },
            { text: reviews ? numberText(reviews) : null, unit: ' reviews' },
            { text: xp ? numberText(xp) : null, unit: ' XP' },
          ];
          return (
            <li key={key} className="py-2 text-sm sm:flex sm:items-center sm:gap-3">
              <span className={`flex min-w-0 flex-1 items-center gap-2 ${INDENT[depth]}`}>
                <TopicDot color={tree.color(topic._id)} />
                <Link to={`/stem/topics/${topic._id}`} className={depth ? 'min-w-0 break-words hover:underline' : 'min-w-0 font-semibold break-words hover:underline'}>
                  {topic.name}
                </Link>
              </span>
              <span className={`block text-xs text-base-content/70 sm:hidden ${INDENT[depth]}`}>
                {values.filter(({ text }) => text).map(({ text, unit }) => text + unit).join(' · ')}
              </span>
              {values.map(({ text, unit }, index) => (
                <span key={unit || index} className="hidden w-24 text-right tabular-nums sm:block">
                  {text ?? '-'}
                </span>
              ))}
            </li>
          );
        })}
      </ul>
      {shown.length < rows.length && (
        <Button size="sm" onClick={() => setShowAll(true)}>
          Show all topics
        </Button>
      )}
    </Box>
  );
}

interface Row {
  id: string;
  to: string;
  name: string;
  facts: (string | false)[];
}

function Table({ title, rows }: { title: string; rows: Row[] }) {
  const [showAll, setShowAll] = useState(false);
  if (!rows.length) return null;
  const shown = showAll ? rows : rows.slice(0, SHOWN_ROWS);
  return (
    <Box title={title}>
      <ul className="divide-y divide-base-300/60">
        {shown.map(({ id, to, name, facts }) => (
          <li key={id} className="py-2">
            <Link to={to} className="text-sm font-medium break-words hover:underline">
              {name}
            </Link>
            <p className="text-xs break-words text-base-content/70 tabular-nums">{facts.filter(Boolean).join(' · ')}</p>
          </li>
        ))}
      </ul>
      {shown.length < rows.length && (
        <Button size="sm" onClick={() => setShowAll(true)}>
          Show all ({rows.length})
        </Button>
      )}
    </Box>
  );
}

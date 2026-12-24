import { useState } from 'react';
import { Link } from 'react-router-dom';
import { StatsCard } from '../../components/stats/StatsParts';
import Button from '../../components/ui/Button';
import { useDateFormatting } from '../../hooks/useDateFormatting';
import { numberText } from '../../utils/numberText';
import { plural } from '../../utils/plural';
import { zonedDayTimeToUtc } from '../../utils/timezone';
import { minutesText, partText } from '../labels';
import type { TopicTree } from '../topicTree';
import type { StemStats, StemTopic, TopicStats } from '../types';
import StemStatsTable from './StemStatsTable';
import TopicDot from './TopicDot';

/** What the user studied: the topics, the resources, and the topics without study. */
export default function StemStatsTopics({ stats, tree }: { stats: StemStats; tree: TopicTree }) {
  const { topics, resources, neglected } = stats;
  const { formatDateOnly, timezone } = useDateFormatting();
  return (
    <div className="space-y-5">
      {topics.length + resources.length === 0 && (
        <p className="surface px-4 py-12 text-center text-base-content/70">Nothing to show in this period.</p>
      )}
      <TopicTable topics={topics} tree={tree} />
      <div className="grid min-w-0 items-start gap-5 lg:grid-cols-2">
        <StemStatsTable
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
        <StemStatsTable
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
    <StatsCard title="Topics">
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
    </StatsCard>
  );
}

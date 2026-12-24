import { numberText } from '../../utils/numberText';
import { plural } from '../../utils/plural';
import { minutesText } from '../labels';
import { useStemResources, useStemTopics } from '../queries';
import type { ResourceStats, TopicStats } from '../types';
import ResourceCover from './ResourceCover';
import TopicDot from './TopicDot';

const exercisesText = (count: number) => `${numberText(count)} new ${plural(count, 'exercise', 'exercises')}`;

export function EmptyPeriod({ children }: { children: string }) {
  return <p className="py-6 text-center text-sm text-base-content/70">{children}</p>;
}

export function TopTopics({ topics, unit }: { topics: TopicStats[]; unit: 'year' | 'month' }) {
  const { tree } = useStemTopics();
  return topics.length ? (
    <ol className="grid gap-3 text-sm">
      {topics.map((topic) => (
        <li key={topic._id} className="flex items-start gap-2">
          <span className="mt-1.5 flex">
            <TopicDot color={tree.color(topic._id)} />
          </span>
          <span className="min-w-0">
            <span className="block break-words font-medium">{tree.get(topic._id)?.name}</span>
            <span className="block text-xs text-base-content/70">
              {[topic.minutes > 0 && minutesText(topic.minutes), topic.exercises > 0 && exercisesText(topic.exercises)]
                .filter(Boolean)
                .join(' · ')}
            </span>
          </span>
        </li>
      ))}
    </ol>
  ) : (
    <EmptyPeriod>{`No topics this ${unit}.`}</EmptyPeriod>
  );
}

export function TopResources({ resources, unit }: { resources: ResourceStats[]; unit: 'year' | 'month' }) {
  const { data: all = [] } = useStemResources();
  return resources.length ? (
    <ol className="grid gap-3 text-sm">
      {resources.map(({ _id: id, title, minutes, exercises }) => {
        const resource = all.find((other) => other._id === id);
        return (
          <li key={id} className="flex items-center gap-3">
            <ResourceCover kind={resource?.kind ?? 'other'} image={resource?.image ?? null} className="h-12 w-9" />
            <span className="min-w-0">
              <span className="line-clamp-2 font-medium">{title}</span>
              <span className="block text-xs text-base-content/70">
                {[minutes > 0 && minutesText(minutes), exercises > 0 && exercisesText(exercises)].filter(Boolean).join(' · ')}
              </span>
            </span>
          </li>
        );
      })}
    </ol>
  ) : (
    <EmptyPeriod>{`No resources this ${unit}.`}</EmptyPeriod>
  );
}

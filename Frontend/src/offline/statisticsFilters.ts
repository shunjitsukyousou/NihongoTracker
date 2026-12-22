import { buildTopicTree } from '../stem/topicTree';
import type { StemResource, StemStats, StemTopic } from '../stem/types';
import type { ITag, IUserStats } from '../types';

const MAX_RESOURCES = 10;
const MAX_TOPICS = 20;
const MAX_TAGS = 10;

interface Source {
  stem: Pick<StemStats, 'topics'>;
  languages: Pick<IUserStats, 'statsByType'>;
  resources: Pick<StemResource, '_id' | 'kind' | 'lastLogAt'>[];
  topics: StemTopic[];
  tags: Pick<ITag, '_id'>[];
}

/** The STEM filters that the phone saves: each used kind, the newest resources, and the subjects and fields with the most time. */
export function stemFilters({ stem, resources, topics }: Source): { topic?: string; resource?: string; kind?: string }[] {
  const tree = buildTopicTree(topics);
  const subjects = tree.below(null).map(({ _id: id }) => id);
  const high = new Set([...subjects, ...subjects.flatMap((id) => tree.below(id).map((topic) => topic._id))]);
  const studied = stem.topics.filter(({ _id: id }) => high.has(id)).sort((a, b) => b.minutes - a.minutes);
  const used = resources
    .filter(({ lastLogAt }) => lastLogAt)
    .sort((a, b) => b.lastLogAt!.localeCompare(a.lastLogAt!));
  return [
    ...[...new Set(used.map(({ kind }) => kind))].map((kind) => ({ kind })),
    ...used.slice(0, MAX_RESOURCES).map(({ _id: resource }) => ({ resource })),
    ...studied.slice(0, MAX_TOPICS).map(({ _id: topic }) => ({ topic })),
  ];
}

/** The filters of the languages: each type with logs, and tags. */
export function languageFilters({ languages, tags }: Source): { type?: string[]; includedTags?: string }[] {
  return [
    ...languages.statsByType.filter(({ count }) => count > 0).map(({ type }) => ({ type: [type] })),
    ...tags.slice(0, MAX_TAGS).map(({ _id: includedTags }) => ({ includedTags })),
  ];
}

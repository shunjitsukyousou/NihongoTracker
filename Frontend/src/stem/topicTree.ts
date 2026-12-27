import type { StemTopic } from './types';

/** The tree has three levels: subject, field, and topic. */
export const MAX_LEVEL = 3;

export interface TopicTree {
  all: StemTopic[];
  get: (id: string) => StemTopic | undefined;
  /** The topics directly below a parent, or the subjects for null. */
  below: (parent: string | null) => StemTopic[];
  /** The names from the subject to the topic, one list for each parent. */
  paths: (id: string) => string[][];
  /** The color of the topic, or of the first topic above that has one. */
  color: (id: string) => string | null;
  /** Whether a topic is somewhere below another one. */
  isBelow: (id: string, above: string) => boolean;
  /** The number of levels from this topic down, with the topic itself. */
  height: (id: string) => number;
}

function compare(a: StemTopic, b: StemTopic) {
  return a.order - b.order || a.name.localeCompare(b.name) || (a._id < b._id ? -1 : 1);
}

/** Reads the flat list of the server as a tree. A topic with two parents is below both. */
export function buildTopicTree(topics: StemTopic[]): TopicTree {
  const byId = new Map(topics.map((topic) => [topic._id, topic]));
  const children = new Map<string | null, StemTopic[]>();
  for (const topic of [...topics].sort(compare)) {
    for (const parent of topic.parents.length ? topic.parents : [null])
      children.set(parent, [...(children.get(parent) ?? []), topic]);
  }
  const below = (parent: string | null) => children.get(parent) ?? [];
  const paths = (id: string): string[][] => {
    const topic = byId.get(id);
    if (!topic) return [];
    if (!topic.parents.length) return [[topic.name]];
    return topic.parents.flatMap(paths).map((path) => [...path, topic.name]);
  };
  const color = (id: string): string | null => {
    const topic = byId.get(id);
    if (!topic || topic.color) return topic?.color ?? null;
    for (const parent of topic.parents) {
      const found = color(parent);
      if (found) return found;
    }
    return null;
  };
  const isBelow = (id: string, above: string): boolean =>
    byId.get(id)?.parents.some((parent) => parent === above || isBelow(parent, above)) ?? false;
  const height = (id: string): number =>
    1 + Math.max(0, ...below(id).map((topic) => height(topic._id)));
  return { all: topics, get: (id) => byId.get(id), below, paths, color, isBelow, height };
}

export function pathText(path: string[]) {
  return path.join(' › ');
}

/** Whether `child`, with all topics below it, fits below `parent`. */
export function canHold(tree: TopicTree, parent: StemTopic, child: string) {
  return (
    parent._id !== child &&
    !tree.isBelow(parent._id, child) &&
    parent.level + tree.height(child) <= MAX_LEVEL
  );
}

/** Compares names without differences of case, width, or accents. */
export function foldName(text: string) {
  return text
    .normalize('NFKD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ');
}

/** The topics whose name has a text: the same name first, then the names that start with it. */
export function matchTopics(topics: StemTopic[], text: string): StemTopic[] {
  const words = foldName(text);
  const rank = (name: string) => (name === words ? 0 : name.startsWith(words) ? 1 : 2);
  return topics
    .map((topic) => ({ topic, name: foldName(topic.name) }))
    .filter(({ name }) => name.includes(words))
    .sort((a, b) => rank(a.name) - rank(b.name))
    .map(({ topic }) => topic);
}

/** The order of the siblings after a step of one visible topic. Null when it is at the end. */
export function moveSibling(
  siblings: StemTopic[],
  id: string,
  step: -1 | 1,
  isVisible: (topic: StemTopic) => boolean = () => true,
): string[] | null {
  const visible = siblings.filter((topic) => topic._id === id || isVisible(topic));
  const target = visible[visible.findIndex((topic) => topic._id === id) + step];
  if (!target) return null;
  const ids = siblings.map((topic) => topic._id).filter((other) => other !== id);
  ids.splice(ids.indexOf(target._id) + (step === 1 ? 1 : 0), 0, id);
  return ids;
}

/** The topics of a list that have no topic of the list below them. */
export function lowestTopics(tree: TopicTree, topics: string[]): string[] {
  return topics.filter((id) => !tree.below(id).some((below) => topics.includes(below._id)));
}

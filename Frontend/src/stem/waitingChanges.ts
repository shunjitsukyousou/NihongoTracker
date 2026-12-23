import type { LevelNode, Levels } from '../api/levelsApi';
import { levelNode } from '../utils/levelCurve';
import type { TopicTree } from './topicTree';
import type { StemLog, StemLogRow, StemTopic, TriedCounts } from './types';
import { withAbove, type WaitingLog } from './waitingLogs';
import { countedOperations, type WaitingRecord } from './waitingRecords';

/** A log before and after a change that waits. A new log has no `before`, and a deleted one no `after`. */
export interface LogStep {
  before?: StemLog;
  after?: StemLog;
}

/** The changes of logs that the computer does not have, in their order. */
export async function waitingSteps(): Promise<LogStep[]> {
  return (await countedOperations()).flatMap(({ type, payload }): LogStep[] => {
    if (type === 'stemLog') return [{ after: (payload as unknown as WaitingLog).view }];
    const record = payload as unknown as WaitingRecord;
    if (type !== 'stemRecord' || record.kind !== 'log') return [];
    return [{ before: record.before, ...(record.action === 'change' ? { after: record.view } : {}) }];
  });
}

/** The logs that count, with 1 for a log to add and -1 for a log to take away. */
export const signedLogs = (steps: LogStep[]): [StemLog, 1 | -1][] =>
  steps.flatMap(({ before, after }) => [
    ...(before ? [[before, -1] as [StemLog, -1]] : []),
    ...(after ? [[after, 1] as [StemLog, 1]] : []),
  ]);

/** Adds first tries to counts, or takes them away. */
export function addTried<Counts extends TriedCounts>(counts: Counts, rows: StemLogRow[], sign: 1 | -1): Counts {
  const first = rows.filter((row) => row.source === 'first');
  const right = first.filter((row) => row.result === 'right').length;
  return { ...counts, tried: Math.max(0, counts.tried + sign * first.length), right: Math.max(0, counts.right + sign * right) };
}

export function addToTopics<T extends StemTopic>(topics: T[], steps: LogStep[], tree: TopicTree): T[] {
  return signedLogs(steps).reduce((all, [log, sign]) => {
    const own = new Set(withAbove(tree, log.allTopics));
    return all.map((topic) => {
      if (!own.has(topic._id)) return topic;
      const rows = log.exercises.filter((row) => withAbove(tree, row.topics).includes(topic._id));
      return {
        ...topic,
        minutes: Math.max(0, topic.minutes + sign * (log.minutes ?? 0)),
        logs: Math.max(0, topic.logs + sign),
        exercises: addTried(topic.exercises, rows, sign),
      };
    });
  }, topics);
}

/** The XP of a row for each topic. The same rule as `Xp::new` in `Stem/src/xp.rs`. */
export function xpByTopic(tree: TopicTree, { topics, shares, xp }: Pick<StemLogRow, 'topics' | 'shares' | 'xp'>) {
  const found = new Map<string, { total: number; own: number }>();
  const at = (id: string) => {
    const sum = found.get(id) ?? { total: 0, own: 0 };
    found.set(id, sum);
    return sum;
  };
  const isIn = (id: string, other: string) => id === other || tree.isBelow(id, other);
  const known = topics.filter((id) => tree.get(id));
  const lowest = known.filter((id) => !known.some((other) => tree.isBelow(other, id)));
  const subjects = withAbove(tree, known).filter((id) => !tree.get(id)!.parents.length);
  const share = (subject: string) => (shares ? (shares[subject] ?? 0) : 1);
  const all = subjects.reduce((sum, subject) => sum + share(subject), 0);
  const addUp = (id: string, subject: string, part: number) => {
    at(id).total += part;
    const parents = tree.get(id)!.parents.filter((parent) => isIn(parent, subject));
    parents.forEach((parent) => addUp(parent, subject, part / parents.length));
  };
  for (const subject of subjects) {
    const part = xp * (all > 0 ? share(subject) / all : 1 / subjects.length);
    const below = lowest.filter((id) => isIn(id, subject));
    for (const topic of below) {
      at(topic).own += part / below.length;
      addUp(topic, subject, part / below.length);
    }
  }
  return found;
}

const moved = (node: LevelNode | undefined, xp: number) => levelNode(Math.max(0, (node?.xp ?? 0) + xp));

/** Adds the XP of the waiting changes. A row whose XP only the computer knows adds nothing. */
export function addToLevels(levels: Levels, steps: LogStep[], tree: TopicTree): Levels {
  const rows = signedLogs(steps).flatMap(([log, sign]) => log.exercises.map((row) => ({ ...row, xp: row.xp * sign })));
  const sum = rows.reduce((total, { xp }) => total + xp, 0);
  if (!rows.some(({ xp }) => xp)) return levels;
  const topics = { ...levels.stem.topics };
  for (const row of rows)
    for (const [id, { total, own }] of xpByTopic(tree, row))
      topics[id] = { ...moved(topics[id], total), ownXp: Math.max(0, Math.round(((topics[id]?.ownXp ?? 0) + own) * 100) / 100) };
  const stem = moved(levels.stem, sum);
  return {
    ...levels,
    // The main level counts whole XP of STEM.
    total: moved(levels.total, Math.round(stem.xp) - Math.round(levels.stem.xp)),
    stem: { ...stem, topics },
  };
}

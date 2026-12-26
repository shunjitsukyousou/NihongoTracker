import { plural } from '../utils/plural';
import { lowestTopics, type TopicTree } from './topicTree';
import type { StemLog } from './types';

const BACK = 'You can restore them from "Deleted logs" in the settings for 30 days.';

/** What goes with the logs, for the question before a delete. */
export function deleteLogsText(logs: StemLog[]): string {
  const tries = logs.reduce((sum, log) => sum + log.exercises.length, 0);
  if (!tries) return BACK;
  return `This also deletes ${tries} ${plural(tries, 'try', 'tries')} of exercises. ${BACK}`;
}

/** The names of a log: its resource, or its topics. */
export function logTitle(log: StemLog, tree: TopicTree): string {
  if (log.resource) return log.resource.title;
  const names = lowestTopics(tree, log.allTopics).flatMap((id) => tree.get(id)?.name ?? []);
  return names.join(', ') || 'Study';
}

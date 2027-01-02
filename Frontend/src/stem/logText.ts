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

const MAX_QUIZ_NAMES = 3;

/** The names of a log: its resource, or its topics. A log of quizzes has both, because it has no sections. */
export function logTitle(log: StemLog, tree: TopicTree): string {
  const names = lowestTopics(tree, log.allTopics).flatMap((id) => tree.get(id)?.name ?? []);
  if (!log.resource) return names.join(', ') || 'Study';
  if (log.resource.kind !== 'quiz' || !names.length) return log.resource.title;
  const more = names.length - MAX_QUIZ_NAMES;
  return `${log.resource.title}: ${names.slice(0, MAX_QUIZ_NAMES).join(', ')}${more > 0 ? `, and ${more} more` : ''}`;
}

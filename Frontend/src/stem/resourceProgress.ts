import { plural } from '../utils/plural';
import { QUIZZES_ID, type ExerciseCounts, type StemResource, type StemResourceDetail, type StemSection } from './types';

/**
 * The active resources, the one with the newest log first. A new one without a log counts from its start.
 * The one of the quizzes is left out, because the quizzes go on in their own page.
 */
export function activeResources(resources: StemResource[], count: number): StemResource[] {
  const newest = ({ lastLogAt, createdAt }: StemResource) => lastLogAt ?? createdAt;
  return resources
    .filter((resource) => resource.status === 'active' && resource._id !== QUIZZES_ID)
    .sort((a, b) => newest(b).localeCompare(newest(a)))
    .slice(0, count);
}

/** The last section of the newest log, in book order. A deleted section is not in the resource. */
export function lastSection(resource: StemResourceDetail): StemSection | undefined {
  const last = resource.lastSections ?? [];
  return resource.sections.filter((section) => last.includes(section._id)).pop();
}

/** Such as "31 of 46 exercises". Null without exercises. */
export function exercisesText({ tried, count }: ExerciseCounts): string | null {
  if (!tried && !count) return null;
  const all = count ?? tried;
  return all > tried ? `${tried} of ${all} exercises` : `${tried} ${plural(tried, 'exercise', 'exercises')}`;
}

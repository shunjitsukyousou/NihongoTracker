import { getSavedLevelsFn, type Levels } from '../api/levelsApi';
import { getStemTopicsFn } from '../api/stemApi';
import { celebrateStem } from './celebrate';
import { buildTopicTree } from './topicTree';

/** The levels before the waiting logs reach the computer. */
export const levelsBefore = () => getSavedLevelsFn().catch(() => null);

/** Shows one animation for the STEM logs that waited on the phone and reached the computer. */
export async function celebrateLate(xp: number, before: Levels | null) {
  const topics = await getStemTopicsFn().catch(() => null);
  if (topics) await celebrateStem(xp, before, buildTopicTree(topics));
}

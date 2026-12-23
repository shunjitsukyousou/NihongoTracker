import { buildTopicTree } from '../stem/topicTree';
import { addToLevels, waitingSteps } from '../stem/waitingChanges';
import { isNativeApp } from '../utils/nativeRuntime';
import api from './axiosConfig';
import { getStemTopicsFn } from './stemApi';

/** XP with its level. Keep the fields equal to `node` in Server/src/level.rs. */
export interface LevelNode {
  xp: number;
  level: number;
  /** The XP where the level starts. */
  levelXp: number;
  nextLevelXp: number;
}

export interface Levels {
  /** The main level: the languages and STEM. */
  total: LevelNode;
  languages: LevelNode & { byLanguage: Record<string, LevelNode>; reading: LevelNode; listening: LevelNode };
  /** `ownXp` is the part of a topic that belongs to no topic below it. A topic without XP is missing. */
  stem: LevelNode & { topics: Record<string, LevelNode & { ownXp: number }> };
}

/** The levels of the computer, without the logs that wait. The animation compares two of them. */
export async function getSavedLevelsFn() {
  return (await api.get<Levels>('levels')).data;
}

/** The levels, with the XP that the phone knows of its waiting logs. */
export async function getLevelsFn() {
  const levels = await getSavedLevelsFn();
  const steps = isNativeApp() ? await waitingSteps() : [];
  return steps.length ? addToLevels(levels, steps, buildTopicTree(await getStemTopicsFn().catch(() => []))) : levels;
}

import api from './axiosConfig';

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

export async function getLevelsFn() {
  return (await api.get<Levels>('levels')).data;
}

import type { LevelNode } from '../api/levelsApi';

// Keep the curve equal to `Server/src/level.rs`.
const XP_VAR = 0.07;
const XP_DIFF = 1.75;

const xpForLevel = (level: number) => Math.floor((level / XP_VAR) ** XP_DIFF);

/** The level of some XP, as the server answers it. */
export function levelNode(xp: number): LevelNode {
  const level = xp > 0 ? Math.floor(xp ** (1 / XP_DIFF) * XP_VAR) : 0;
  return { xp: Math.round(xp * 100) / 100, level, levelXp: xpForLevel(level), nextLevelXp: xpForLevel(level + 1) };
}

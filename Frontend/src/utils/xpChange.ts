import type { LevelNode } from '../api/levelsApi';
import { numberText } from './numberText';

type XpAndLevel = Pick<LevelNode, 'xp' | 'level'>;

/** How the XP and the level changed, such as "+150 XP (12,300 to 12,450), level 12 to 13". Null without a change. */
export function xpChangeText(before: XpAndLevel, after: XpAndLevel): string | null {
  const change = Math.round(after.xp) - Math.round(before.xp);
  if (!change) return null;
  const level = before.level === after.level ? `level ${after.level}` : `level ${before.level} to ${after.level}`;
  return `${change > 0 ? '+' : ''}${numberText(change)} XP (${numberText(before.xp)} to ${numberText(after.xp)}), ${level}`;
}

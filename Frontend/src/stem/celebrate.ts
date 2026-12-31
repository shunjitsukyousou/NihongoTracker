import { getLevelsFn, type LevelNode, type Levels } from '../api/levelsApi';
import { celebrateLog } from '../store/logCelebration';
import type { ILogCelebration, INamedLevelUp } from '../types';
import { languageName } from '../utils/immersionLanguages';
import type { TopicTree } from './topicTree';

const bar = ({ xp, level, levelXp, nextLevelXp }: LevelNode) =>
  ({ current: Math.round(xp), toCurrentLevel: levelXp, toNextLevel: nextLevelXp, level });

/** The animation after a STEM log: its XP on the STEM level, then each level that went up. */
export function stemCelebration(xp: number, before: Levels, after: Levels, tree: TopicTree): ILogCelebration {
  const up = (name: string, from: LevelNode | undefined, to: LevelNode | undefined): INamedLevelUp[] =>
    to && to.level > (from?.level ?? 0) ? [{ name, from: from?.level ?? 0, to: to.level, xp: bar(to) }] : [];
  const subjects = tree.below(null);
  return {
    name: 'STEM',
    xpGained: Math.round(xp),
    streak: 0,
    xp: bar(after.stem),
    levelUps: [
      ...subjects.flatMap(({ _id: id, name }) => up(name, before.stem.topics[id], after.stem.topics[id])),
      ...up('STEM', before.stem, after.stem),
      // STEM in a language raises the level of the language too.
      ...Object.entries(after.languages.byLanguage).flatMap(([code, level]) => up(languageName(code), before.languages.byLanguage[code], level)),
      ...up('Total', before.total, after.total),
    ],
  };
}

/** Shows the animation for a saved log. Without XP or without the computer, there is none. */
export async function celebrateStem(xp: number, before: Levels | null, tree: TopicTree) {
  if (Math.round(xp) < 1 || !before) return;
  const after = await getLevelsFn().catch(() => null);
  if (after) celebrateLog(stemCelebration(xp, before, after, tree));
}

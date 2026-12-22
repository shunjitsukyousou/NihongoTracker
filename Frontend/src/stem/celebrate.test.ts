import { expect, it } from 'vitest';
import type { LevelNode, Levels } from '../api/levelsApi';
import { stemCelebration } from './celebrate';
import { buildTopicTree } from './topicTree';
import type { StemTopic } from './types';

const node = (xp: number, level: number): LevelNode => ({ xp, level, levelXp: level * 100, nextLevelXp: (level + 1) * 100 });
const levels = (math: number, total: number): Levels => ({
  total: node(total, Math.floor(total / 100)),
  languages: { ...node(0, 0), byLanguage: {}, reading: node(0, 0), listening: node(0, 0) },
  stem: { ...node(math, Math.floor(math / 100)), topics: math ? { math: { ...node(math, Math.floor(math / 100)), ownXp: 0 } } : {} },
});
const tree = buildTopicTree([{ _id: 'math', name: 'Math', parents: [], order: 1 } as unknown as StemTopic]);

it('shows the STEM level, and each level that went up', () => {
  const shown = stemCelebration(120.4, levels(0, 310), levels(120.4, 430), tree);
  expect(shown).toMatchObject({ name: 'STEM', xpGained: 120, xp: { current: 120, level: 1, toCurrentLevel: 100, toNextLevel: 200 } });
  expect(shown.levelUps?.map(({ name, from, to }) => [name, from, to])).toEqual([['Math', 0, 1], ['STEM', 0, 1], ['Total', 3, 4]]);
  expect(stemCelebration(10, levels(120, 430), levels(130, 440), tree).levelUps).toEqual([]);
});

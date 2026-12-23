import { describe, expect, it } from 'vitest';
import type { Levels } from '../api/levelsApi';
import type { Study } from '../api/studyApi';
import { addToStudy } from '../offline/waitingStudy';
import type { ICreateLog } from '../types';
import { levelNode } from '../utils/levelCurve';
import { streaksOf } from '../utils/streaks';
import { buildTopicTree } from './topicTree';
import type { StemLog, StemLogRow, StemTopic } from './types';
import { addToLevels, addToTopics, xpByTopic } from './waitingChanges';

const topic = (id: string, ...parents: string[]) =>
  ({ _id: id, name: id, parents, order: 1, minutes: 10, logs: 1, exercises: { tried: 1, right: 1 } }) as unknown as StemTopic;
const topics = [
  topic('math'), topic('physics'), topic('algebra', 'math'), topic('calculus', 'math'), topic('vectors', 'algebra', 'calculus'), topic('dynamics', 'physics'),
];
const tree = buildTopicTree(topics);
const row = (own: string[], xp: number, more: Partial<StemLogRow> = {}) =>
  ({ topics: own, xp, shares: null, source: 'first', result: 'right', ...more }) as StemLogRow;
const log = (more: Partial<StemLog>) =>
  ({ date: '2026-12-22T12:00:00Z', minutes: 30, allTopics: ['algebra', 'math'], exercises: [], ...more }) as StemLog;

describe('topics', () => {
  it('counts a new log and takes a deleted one away', () => {
    const after = addToTopics(topics, [{ after: log({ exercises: [row(['algebra'], 4), row(['algebra'], 0, { result: 'wrong' })] }) }], tree);
    expect(after.slice(0, 3)).toMatchObject([
      { minutes: 40, logs: 2, exercises: { tried: 3, right: 2 } }, { minutes: 10, logs: 1 }, { minutes: 40, logs: 2 },
    ]);
    expect(addToTopics(topics, [{ before: log({ minutes: 10 }) }], tree)[0]).toMatchObject({ minutes: 0, logs: 0 });
  });
});

describe('XP', () => {
  it('splits as the server does', () => {
    const of = (own: string[], xp: number, shares: Record<string, number> | null = null) =>
      Object.fromEntries([...xpByTopic(tree, { topics: own, xp, shares })].map(([id, { total, own: part }]) => [id, [total, part]]));
    expect(of(['algebra', 'vectors'], 10)).toEqual({ vectors: [10, 10], algebra: [5, 0], calculus: [5, 0], math: [10, 0] });
    expect(of(['calculus', 'dynamics'], 10, { math: 40, physics: 60 })).toEqual({
      calculus: [4, 4], math: [4, 0], dynamics: [6, 6], physics: [6, 0],
    });
  });

  it('gives the levels of the server', () => {
    // The values come from `Server/src/level.rs`.
    expect(levelNode(0)).toEqual({ xp: 0, level: 0, levelXp: 0, nextLevelXp: 104 });
    expect(levelNode(105).level).toBe(1);
    const levels = {
      total: levelNode(200.4), languages: levelNode(100), stem: { ...levelNode(100.4), topics: { algebra: { ...levelNode(100.4), ownXp: 100.4 } } },
    } as unknown as Levels;
    const after = addToLevels(levels, [{ after: log({ exercises: [row(['algebra'], 8)] }) }], tree);
    expect(after.stem).toMatchObject({ xp: 108.4, level: 1 });
    expect(after.stem.topics.algebra).toMatchObject({ xp: 108.4, ownXp: 108.4 });
    expect(after.stem.topics.math.xp).toBe(8);
    expect(addToLevels(levels, [{ after: log({}) }], tree)).toBe(levels);
  });
});

describe('days', () => {
  it('counts streaks until the day after the last study', () => {
    const days = ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-20', '2026-12-21'];
    expect(streaksOf(days, '2026-12-22')).toEqual({ current: 2, longest: 3 });
    expect(streaksOf(days, '2026-12-23')).toEqual({ current: 0, longest: 3 });
    expect(streaksOf([], '2026-12-23')).toEqual({ current: 0, longest: 0 });
  });

  it('adds the study of both sides', () => {
    const none = { current: 0, longest: 0 };
    const study: Study = {
      today: '2026-12-21',
      days: [{ day: '2026-12-21', languages: { minutes: 10, chars: 0, xp: 5 }, byLanguage: { ja: { minutes: 10, chars: 0, xp: 5 } } }],
      totals: { languages: { minutes: 10, xp: 5 }, stem: { minutes: 0, xp: 0 }, byLanguage: { ja: { minutes: 10, chars: 0, xp: 5 } } },
      streaks: { languages: none, byLanguage: {}, stem: none, bySubject: {}, both: none, bothByLanguage: {} },
    };
    const now = new Date('2026-12-22T15:00:00Z');
    const rule = { timezone: 'UTC', dayStartHour: 0, weekStartsOn: 1 as const };
    const waiting = {
      logs: [{ type: 'anime', episodes: 2, date: now } as unknown as ICreateLog],
      steps: [{ after: log({ exercises: [row(['algebra'], 6)] }) }],
      reviews: [{ result: 'right' as const, seconds: 120, date: now.toISOString() }],
    };
    const after = addToStudy(study, waiting, rule, now);
    expect(after.today).toBe('2026-12-22');
    expect(after.days[1]).toEqual({
      day: '2026-12-22', languages: { minutes: 48, chars: 0, xp: 0 }, byLanguage: { ja: { minutes: 48, chars: 0, xp: 0 } },
      stem: { minutes: 32, reviewMinutes: 2, reviews: 1, reviewsRight: 1 },
    });
    expect(after.totals).toMatchObject({ languages: { minutes: 58, xp: 5 }, stem: { minutes: 32, xp: 6 } });
    expect(after.streaks).toMatchObject({ languages: { current: 2 }, stem: { current: 1 }, both: { current: 1 }, bothByLanguage: { ja: { current: 1 } } });
    expect(addToStudy(study, { logs: [], steps: [], reviews: [] }, rule, now)).toBe(study);
  });
});

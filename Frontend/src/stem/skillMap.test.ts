import { describe, expect, it } from 'vitest';
import { buildSkillMap, weakNeeds } from './skillMap';
import type { StemSkill } from './types';

const skill = (_id: string, needs: string[], known: StemSkill['known'] = null): StemSkill => ({
  _id,
  needs,
  known,
  state: 'not-started',
  exercises: 0,
  rightDays: 0,
  score: null,
  idleDays: null,
  doubts: 0,
  quizAnswers: 0,
  quizRight: 0,
});

const map = buildSkillMap([
  skill('numbers', [], 'covered'),
  skill('algebra', ['numbers'], 'covered'),
  skill('functions', ['algebra'], 'marked'),
  skill('limits', ['functions', 'numbers']),
  skill('vectors', ['algebra']),
]);

describe('buildSkillMap', () => {
  it('finds what a skill opens', () => {
    expect(map.opens('algebra')).toEqual(['functions', 'vectors']);
    expect(map.opens('limits')).toEqual([]);
    expect([...map.above('algebra')].sort()).toEqual(['functions', 'limits', 'vectors']);
  });

  it('counts the longest way down', () => {
    expect(['numbers', 'algebra', 'limits'].map(map.depth)).toEqual([0, 1, 3]);
  });

  it('finds the needs that are not solid', () => {
    const mixed = buildSkillMap([
      { ...skill('algebra', []), state: 'solid' },
      { ...skill('functions', ['algebra']), state: 'fading' },
      skill('limits', ['functions', 'algebra']),
      skill('series', ['limits', 'functions']),
    ]);
    expect(weakNeeds(mixed, ['limits'])).toEqual(['functions']);
    expect(weakNeeds(mixed, ['limits', 'series', 'field'])).toEqual(['functions']);
    expect(weakNeeds(mixed, ['functions'])).toEqual([]);
  });

  it('names the mark that covers a skill', () => {
    expect(map.coveredBy('numbers')).toEqual(['functions']);
    expect(map.coveredBy('functions')).toEqual([]);
    expect(map.coveredBy('vectors')).toEqual([]);
  });
});

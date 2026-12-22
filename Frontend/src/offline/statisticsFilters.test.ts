import { describe, expect, it } from 'vitest';
import type { StemStats, StemTopic } from '../stem/types';
import type { IUserStats } from '../types';
import { languageFilters, stemFilters } from './statisticsFilters';

const topic = (id: string, ...parents: string[]) => ({ _id: id, name: id, parents, order: 0 }) as unknown as StemTopic;
const studied = (id: string, minutes: number) => ({ _id: id, minutes }) as StemStats['topics'][number];
const type = (name: string, count: number) => ({ type: name, count }) as IUserStats['statsByType'][number];

const source = {
  stem: { topics: [studied('math', 90), studied('algebra', 30), studied('calculus', 60), studied('groups', 30)] },
  languages: { statsByType: [type('anime', 2), type('vn', 0)] },
  resources: [
    { _id: 'old', kind: 'textbook', lastLogAt: '2026-01-01T00:00:00Z' },
    { _id: 'unused', kind: 'course', lastLogAt: null },
    { _id: 'new', kind: 'textbook', lastLogAt: '2026-12-01T00:00:00Z' },
  ],
  topics: [topic('math'), topic('physics'), topic('algebra', 'math'), topic('calculus', 'math'), topic('groups', 'algebra')],
  tags: [{ _id: 'tag' }],
} as Parameters<typeof stemFilters>[0];

describe('the saved filters of the statistics', () => {
  it('has the used kinds and resources, and the high topics with study', () => {
    expect(stemFilters(source)).toEqual([
      { kind: 'textbook' }, { resource: 'new' }, { resource: 'old' },
      { topic: 'math' }, { topic: 'calculus' }, { topic: 'algebra' },
    ]);
  });

  it('has the types with logs, and the tags', () => {
    expect(languageFilters(source)).toEqual([{ type: ['anime'] }, { includedTags: 'tag' }]);
  });
});

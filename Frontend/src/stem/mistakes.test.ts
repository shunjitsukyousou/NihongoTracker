import { expect, it } from 'vitest';
import { mistakeGroups } from './mistakes';
import type { StemExercise } from './types';

const exercise = (id: string, topics: string[], lastResult: 'right' | 'wrong', lastDate: string) =>
  ({ _id: id, topics, lastResult, lastDate, unsure: false }) as StemExercise;
const shown = (groups: ReturnType<typeof mistakeGroups>) =>
  groups.map(({ topic, open, exercises }) => `${topic}${open}:${exercises.map(({ _id }) => _id).join('')}`);

it('groups the mistakes by skill, the most open ones first', () => {
  const all = [
    exercise('1', ['a'], 'right', '2026-12-09'),
    exercise('2', ['a', 'b'], 'wrong', '2026-12-01'),
    exercise('3', ['b'], 'wrong', '2026-12-05'),
  ];
  expect(shown(mistakeGroups(all))).toEqual(['b2:32', 'a1:21']);
  expect(shown(mistakeGroups(all, (topic) => topic === 'a'))).toEqual(['a1:21']);
});

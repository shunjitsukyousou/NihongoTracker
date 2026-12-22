import { expect, it } from 'vitest';
import type { INamedLevelUp } from '../types';
import { joinLevelUps } from './logCelebration';

it('tells each level once when two logs arrive together', () => {
  const up = (name: string, from: number, to: number) => ({ name, from, to }) as INamedLevelUp;
  expect(joinLevelUps([up('Math', 1, 2), up('STEM', 0, 1)], [up('Math', 2, 3), up('Total', 4, 5)])).toEqual([
    up('Math', 1, 3), up('STEM', 0, 1), up('Total', 4, 5),
  ]);
  expect(joinLevelUps(undefined, undefined)).toEqual([]);
});

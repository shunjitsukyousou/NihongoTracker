import { expect, it } from 'vitest';
import { xpChangeText } from './xpChange';

it('says how the XP and the level changed', () => {
  expect(xpChangeText({ xp: 12_300, level: 12 }, { xp: 12_450, level: 13 })).toBe('+150 XP (12,300 to 12,450), level 12 to 13');
  expect(xpChangeText({ xp: 1_500, level: 4 }, { xp: 400, level: 2 })).toBe('-1,100 XP (1,500 to 400), level 4 to 2');
  expect(xpChangeText({ xp: 400, level: 2 }, { xp: 410, level: 2 })).toBe('+10 XP (400 to 410), level 2');
  expect(xpChangeText({ xp: 400, level: 2 }, { xp: 400, level: 2 })).toBeNull();
});

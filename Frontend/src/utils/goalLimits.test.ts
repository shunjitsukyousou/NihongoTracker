import { expect, it } from 'vitest';
import { targetError } from './goalLimits';

it('allows seven times the amount of a day for a week', () => {
  expect(targetError('chars', 160_000, 'weekly')).toBeUndefined();
  expect(targetError('chars', 160_000, 'daily')).toBe('Enter at most 100,000 characters for a day');
  expect(targetError('time', 10_081, 'weekly')).toBe('Enter at most 10,080 minutes for a week');
});

it('needs a target', () => {
  expect(targetError('titles', 0)).toBe('Target must be greater than 0');
  expect(targetError('titles', 5000)).toBeUndefined();
});

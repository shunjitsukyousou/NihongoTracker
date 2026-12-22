import { expect, it } from 'vitest';
import { plural } from './plural';

it('uses the singular only for one', () => {
  expect([0, 1, 2].map((count) => plural(count, 'log', 'logs'))).toEqual(['logs', 'log', 'logs']);
});

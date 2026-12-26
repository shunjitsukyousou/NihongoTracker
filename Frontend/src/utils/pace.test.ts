import { expect, it } from 'vitest';
import { paceText } from './pace';

it('compares a speed with the usual one', () => {
  expect(paceText(11_200, 10_000)).toBe('12% faster');
  expect(paceText(7500, 10_000)).toBe('25% slower');
  expect(paceText(10_400, 10_000)).toBe('Usual speed');
});

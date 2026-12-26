import { expect, test } from 'vitest';
import { isOwnTitle, readLength } from './ownTitles';

test('knows the titles of the owner', () => {
  expect(isOwnTitle('own-1')).toBe(true);
  expect(isOwnTitle('v1')).toBe(false);
  expect(isOwnTitle(undefined)).toBe(false);
});

test('reads a length', () => {
  expect(readLength(' 120,000 ')).toBe(120000);
  expect(readLength('  ')).toBeNull();
  for (const text of ['0', '1.5', '-3', 'many', '100000001']) expect(readLength(text)).toBeUndefined();
});

import { expect, test } from 'vitest';
import { hasCharacters } from './characters';

test('knows the titles whose source has characters', () => {
  expect(hasCharacters('vn', 'v11')).toBe(true);
  expect(hasCharacters('light-novel', '86')).toBe(true);
  expect(hasCharacters('vn', 'own-1')).toBe(false);
  expect(hasCharacters('anime', 'my-anime')).toBe(false);
  expect(hasCharacters('book', '12')).toBe(false);
  expect(hasCharacters()).toBe(false);
});

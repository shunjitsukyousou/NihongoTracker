import { expect, it } from 'vitest';
import { sizeText } from './gamesOnDisk';

it('writes the space', () => {
  expect(sizeText(10)).toBe('1 KB');
  expect(sizeText(700 * 1024 ** 2)).toBe('700 MB');
  expect(sizeText(1.5 * 1024 ** 3)).toBe('1.5 GB');
  expect(sizeText(210.4 * 1024 ** 3)).toBe('210 GB');
});

import { expect, it } from 'vitest';
import { chosenTypesText } from './logTypes';

it('names the chosen types', () => {
  const all = ['anime', 'vn', 'manga', 'book', 'video'];
  expect([all, ['anime'], ['anime', 'vn'], all.slice(1), []].map((types) => chosenTypesText(types, all))).toEqual([
    '', 'Anime', 'Anime, Visual Novel', '4 types', '0 types',
  ]);
});

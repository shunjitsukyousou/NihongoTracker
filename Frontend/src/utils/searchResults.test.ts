import { expect, it } from 'vitest';
import { limitResults } from './searchResults';

it('gives each type a place and keeps the order of the server', () => {
  const items = ['anime', 'anime', 'vn', 'anime', 'manga', 'manga'].map((type, id) => ({ type: type as 'anime' | 'vn' | 'manga', id }));
  const ids = (limit: number) => limitResults(items, limit).map(({ id }) => id);
  expect(ids(3)).toEqual([0, 2, 4]);
  expect(ids(4)).toEqual([0, 1, 2, 4]);
  expect(ids(10)).toEqual([0, 1, 2, 3, 4, 5]);
});

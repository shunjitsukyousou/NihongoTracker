import { expect, it } from 'vitest';
import { readTitleKeys, titleKeyPath, titleStatsPath } from './titleKeys';

it('reads the titles of an address once', () => {
  expect(readTitleKeys('vn:v11,tv show:tvmaze-1,vn:v11,,book')).toEqual(['vn:v11', 'tv show:tvmaze-1']);
  expect(readTitleKeys(null)).toEqual([]);
});

it('writes an address that it reads again', () => {
  const path = titleStatsPath('learner', [{ type: 'vn', contentId: 'v11' }, { type: 'tv show', contentId: 'tvmaze-1' }]);
  const params = new URL(path, 'http://localhost').searchParams;
  expect(params.get('period')).toBe('total');
  expect(readTitleKeys(params.get('titles'))).toEqual(['vn:v11', 'tv show:tvmaze-1']);
  expect(titleKeyPath('tv show:tvmaze-1')).toBe('/tv%20show/tvmaze-1');
});

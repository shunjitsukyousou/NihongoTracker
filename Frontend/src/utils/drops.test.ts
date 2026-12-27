import { expect, it } from 'vitest';
import type { IMediaDocument } from '../types';
import { dropReport } from './drops';

const title = (contentId: string, type: string, fields: object) =>
  ({ contentId, type, mediaStatus: 'dropped', logCount: 1, allMinutes: 60, lastLogDate: '2026-01-01T00:00:00Z', ...fields }) as unknown as IMediaDocument;
const list = [
  title('v1', 'vn', { characters: 1000, totalChars: 100, logLanguage: 'ja' }),
  title('v2', 'vn', { totalChars: 300, logLanguage: 'zh', originalLanguage: 'ja', lastLogDate: '2026-03-01T00:00:00Z' }),
  title('v3', 'vn', { mediaStatus: 'completed', isCompleted: true, characters: 1000, totalChars: 1000 }),
  title('a1', 'anime', { episodes: 12, totalEpisodes: 6 }),
  title('a2', 'anime', { mediaStatus: 'completed', isCompleted: true, logCount: 0, episodes: 12 }),
  title('a3', 'anime', { mediaStatus: 'in_progress', episodes: 12, totalEpisodes: 1 }),
  title('a4', 'anime', { mediaStatus: 'planning', logCount: 0 }),
  // This one was dropped before the start.
  title('b1', 'book', { logCount: 0, characters: 500 }),
  title('b2', 'book', { characters: 500, totalChars: 0 }),
  title('UC1', 'video', {}),
];

it('finds the usual point of a drop', () => {
  const report = dropReport(list, { 'vn:v2': 1000 });
  expect(report.usual).toBeCloseTo(0.3);
  expect([report.known, report.started, report.unstarted]).toEqual([3, 7, 1]);
  expect(report.ranges).toEqual([1, 1, 1, 0]);
  // The newest log comes first. A title without characters in its logs has no part.
  expect(report.titles.map(({ media, progress }) => [media.contentId, progress])).toEqual([['v2', 0.3], ['v1', 0.1], ['a1', 0.5], ['b2', null]]);
});

it('compares the kinds by the part that was dropped', () => {
  const { byType, byLanguage } = dropReport(list);
  expect(byType).toEqual([
    { id: 'book', started: 1, dropped: 1, usual: null },
    { id: 'vn', started: 3, dropped: 2, usual: 0.1 },
    { id: 'anime', started: 3, dropped: 1, usual: 0.5 },
  ]);
  expect(byLanguage.map(({ id, started, dropped }) => [id, started, dropped])).toEqual([['zh', 1, 1], ['ja', 6, 3]]);
});

it('says nothing without a dropped title', () => {
  expect(dropReport([])).toMatchObject({ titles: [], usual: null, known: 0, byType: [] });
});

import { expect, it } from 'vitest';
import type { NextTitle, SeriesNext } from '../api/upNextApi';
import { nextChoices } from './nextTitles';

const title = (contentId: string): NextTitle => ({ contentId, type: 'anime', title: { contentTitleNative: contentId }, isAdult: false });
const sequel = (contentId: string, more: Partial<SeriesNext> = {}): SeriesNext => ({
  ...title(contentId), mediaStatus: null, isOut: true, released: '2020-04', ...more,
});
const shown = (planned: string[], series: SeriesNext[]) =>
  nextChoices(title('1'), planned.map(title), series).map(({ media, note, action }) => [media.contentId, note, action]);

it('puts the sequels before the first planned title', () => {
  expect(shown(['1', '5', '6'], [sequel('2')])).toEqual([['2', 'Next in the series', 'start'], ['5', 'Up next', 'start']]);
  expect(shown(['2', '5'], [sequel('2', { mediaStatus: 'planning' })]).map(([id]) => id)).toEqual(['2', '5']);
  expect(shown([], [])).toEqual([]);
});

it('plans a sequel that is not out', () => {
  const later = { isOut: false, released: '2027-04' };
  expect(shown([], [sequel('2', later), sequel('3', { isOut: false, released: null })])).toEqual([
    ['2', 'Next in the series, out 2027-04', 'plan'],
    ['3', 'Next in the series, not out yet', 'plan'],
  ]);
  expect(shown([], [sequel('2', { ...later, mediaStatus: 'planning' })])[0][2]).toBeNull();
});

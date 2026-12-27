import { describe, expect, it } from 'vitest';
import type { IMediaDocument } from '../types';
import { DEFAULT_LIST_SORT, LIST_COLUMN_IDS, listSortText, nextListSort, parseListSort, shownColumns, sortTitles } from './listTable';

const title = (name: string, values: Partial<IMediaDocument> = {}): IMediaDocument => ({
  contentId: name,
  title: { contentTitleNative: name },
  type: 'vn',
  isAdult: false,
  ...values,
});
const names = (media: IMediaDocument[]) => media.map((item) => item.contentId);

describe('shownColumns', () => {
  it('shows the known words only when a title has them', () => {
    expect(shownColumns([title('a')], 'title')).not.toContain('known');
    expect(shownColumns([title('a')], 'known')).toContain('known');
    expect(shownColumns([title('a'), title('b', { knownWords: 0 })], 'title')).toContain('known');
  });
});

describe('sortTitles', () => {
  const list = [
    title('empty'),
    title('short', { allMinutes: 90 }),
    title('zero', { allMinutes: 0 }),
    title('long', { allMinutes: 600 }),
  ];

  it('puts titles without a value last in both directions', () => {
    expect(names(sortTitles(list, { column: 'hours', descending: true }))).toEqual(['long', 'short', 'empty', 'zero']);
    expect(names(sortTitles(list, { column: 'hours', descending: false }))).toEqual(['short', 'long', 'empty', 'zero']);
  });

  it('sorts statuses by their progress, and dates by their moment', () => {
    const titles = [
      title('b', { mediaStatus: 'dropped', lastLogDate: '2026-02-01T00:00:00.000Z' }),
      title('a', { lastLogDate: '2026-03-01T00:00:00.000Z' }),
      title('c', { isCompleted: true, lastLogDate: '2025-12-01T00:00:00.000Z' }),
    ];
    expect(names(sortTitles(titles, { column: 'status', descending: false }))).toEqual(['c', 'b', 'a']);
    expect(names(sortTitles(titles, { column: 'last', descending: true }))).toEqual(['a', 'b', 'c']);
  });

  it('does not change the given list', () => {
    sortTitles(list, { column: 'title', descending: false });
    expect(names(list)).toEqual(['empty', 'short', 'zero', 'long']);
  });
});

describe('the order in the address', () => {
  it('reads what it writes', () => {
    for (const column of LIST_COLUMN_IDS)
      for (const descending of [true, false])
        expect(parseListSort(listSortText({ column, descending }))).toEqual({ column, descending });
  });

  it('ignores a value that it does not know', () => {
    for (const text of [null, '', 'price.desc', 'toString.asc']) expect(parseListSort(text)).toEqual(DEFAULT_LIST_SORT);
  });

  it('starts with the highest amount, and turns around', () => {
    const first = nextListSort(DEFAULT_LIST_SORT, 'hours');
    expect(first).toEqual({ column: 'hours', descending: true });
    expect(nextListSort(first, 'hours').descending).toBe(false);
    expect(nextListSort(first, 'type').descending).toBe(false);
  });
});

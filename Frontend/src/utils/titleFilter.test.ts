import { describe, expect, it } from 'vitest';
import type { IMediaDocument, IMediaTrack } from '../types';
import { DEFAULT_TITLE_FILTER, filterTitles, readTitleFilter, titlesByStatus, WHOLE_LIST, writeTitleFilter, type TitleFilter } from './titleFilter';

const title = (contentId: string, values: Partial<IMediaDocument> = {}): IMediaDocument => ({
  contentId,
  title: { contentTitleNative: contentId },
  type: 'vn',
  isAdult: false,
  ...values,
});
const track = (language: string, mediaStatus: IMediaTrack['mediaStatus']): IMediaTrack => ({
  language, mediaStatus, isCompleted: mediaStatus === 'completed', completedAt: null, autoCompleteSuppressed: false,
  pass: 1, repeatCount: 0, trackedRepeats: 0, finishDates: [],
});
const ids = (media: IMediaDocument[]) => media.map(({ contentId }) => contentId);

const list = [
  title('reading', { mediaStatus: 'in_progress', trackLanguage: 'ja' }),
  title('done', { mediaStatus: 'completed', type: 'anime', trackLanguage: 'zh' }),
  title('plan', { mediaStatus: 'planning', originalLanguage: 'zh' }),
  title('channel', { type: 'video' }),
  title('both', { mediaStatus: 'in_progress', trackLanguage: 'ja', tracks: [track('ja', 'in_progress'), track('zh', 'dropped')] }),
];

describe('filterTitles', () => {
  it('combines the status, the type, and the language', () => {
    expect(ids(filterTitles(list, DEFAULT_TITLE_FILTER))).toEqual(['reading', 'both']);
    expect(ids(filterTitles(list, { ...WHOLE_LIST, type: 'anime' }))).toEqual(['done']);
    expect(ids(filterTitles(list, { ...WHOLE_LIST, status: 'unset' }))).toEqual(['channel']);
    expect(ids(filterTitles(list, { status: 'planning', type: 'vn', language: 'zh' }))).toEqual(['plan']);
    expect(filterTitles(list, WHOLE_LIST)).toHaveLength(list.length);
  });

  it('reads the status of a title in the chosen language', () => {
    expect(ids(filterTitles(list, { ...WHOLE_LIST, language: 'zh' }))).toEqual(['done', 'plan', 'both']);
    expect(ids(filterTitles(list, { status: 'dropped', type: 'all', language: 'zh' }))).toEqual(['both']);
    expect(filterTitles(list, { status: 'dropped', type: 'all', language: 'ja' })).toEqual([]);
  });
});

it('puts the titles in sections, and leaves out the empty ones', () => {
  expect(titlesByStatus(list).map(({ status, titles }) => [status, ids(titles)])).toEqual([
    ['in_progress', ['reading', 'both']],
    ['planning', ['plan']],
    ['completed', ['done']],
    ['unset', ['channel']],
  ]);
});

describe('the filter in the address', () => {
  it('reads what it writes', () => {
    const filters: TitleFilter[] = [DEFAULT_TITLE_FILTER, WHOLE_LIST, { status: 'unset', type: 'tv show', language: 'zh' }];
    for (const filter of filters) {
      const params = new URLSearchParams();
      writeTitleFilter(params, filter);
      expect(readTitleFilter(new URLSearchParams(params.toString()))).toEqual(filter);
    }
  });

  it('starts with the titles in progress, also for an old or a wrong address', () => {
    for (const address of ['', 'progress=completed,paused', 'progress=x&type=audio', 'type=vn,anime'])
      expect(readTitleFilter(new URLSearchParams(address))).toEqual(DEFAULT_TITLE_FILTER);
  });
});

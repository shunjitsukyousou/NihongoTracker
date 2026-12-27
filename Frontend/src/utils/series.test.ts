import { expect, test } from 'vitest';
import type { ISeriesTitle, ISeriesTotal } from '../types';
import { amountTexts, namingTitle, timeByType } from './series';

const total = (values: Partial<ISeriesTotal>): ISeriesTotal => ({
  logs: 1, minutes: 0, chars: 0, episodes: 0, pages: 0, firstLogDate: null, lastLogDate: null, ...values,
});

test('names only the amounts that exist', () => {
  expect(amountTexts(total({ minutes: 150, chars: 9000, episodes: 1 }))).toEqual(['2.5 h', '9,000 characters', '1 episode']);
  expect(amountTexts(total({}))).toEqual([]);
});

test('adds the time of each type', () => {
  const title = (type: ISeriesTitle['type'], minutes: number) => ({ type, total: total({ minutes }) }) as ISeriesTitle;
  expect(timeByType([title('manga', 0), title('anime', 20), title('anime', 30), title('vn', 90)])).toEqual([
    { type: 'vn', minutes: 90, titles: 1 },
    { type: 'anime', minutes: 50, titles: 2 },
    { type: 'manga', minutes: 0, titles: 1 },
  ]);
});

test('names the series after the title with the most time', () => {
  const title = (contentId: string, minutes: number) => ({ contentId, total: total({ minutes }) }) as ISeriesTitle;
  expect(namingTitle([title('1', 5), title('2', 9)], '1')?.contentId).toBe('2');
  expect(namingTitle([title('1', 0), title('2', 0)], '2')?.contentId).toBe('2');
});

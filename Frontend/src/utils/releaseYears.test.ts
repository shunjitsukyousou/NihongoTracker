import { expect, it } from 'vitest';
import { middleYear, releaseChart } from './releaseYears';

const row = (year: number, type: string, titles: number, minutes: number) => ({ year, type, titles, minutes });
const rows = [row(2018, 'vn', 2, 600), row(2018, 'anime', 1, 0), row(2020, 'vn', 1, 60)];

it('has a bar for each year, also for one without titles', () => {
  expect(releaseChart(rows, 'titles')).toEqual({
    labels: ['2018', '2019', '2020'],
    series: [{ type: 'vn', data: [2, 0, 1] }, { type: 'anime', data: [1, 0, 0] }],
  });
  expect(releaseChart(rows, 'minutes').series).toEqual([{ type: 'vn', data: [600, 0, 60] }]);
});

it('puts the years long ago in the first bar', () => {
  const { labels, series } = releaseChart([...rows, row(1905, 'book', 1, 30), row(1914, 'book', 2, 40)], 'titles');
  expect([labels.length, labels[0], labels[1], labels[39]]).toEqual([40, 'Up to 1981', '1982', '2020']);
  expect(series.find(({ type }) => type === 'book')!.data.slice(0, 2)).toEqual([3, 0]);
});

it('finds the year in the middle', () => {
  expect([middleYear(rows, 'titles'), middleYear(rows, 'minutes'), middleYear([], 'titles')]).toEqual([2018, 2018, null]);
  expect(middleYear([row(2001, 'vn', 1, 0), row(2020, 'vn', 1, 0)], 'titles')).toBe(2020);
});

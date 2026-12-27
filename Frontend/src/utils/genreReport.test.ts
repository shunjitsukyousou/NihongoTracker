import { describe, expect, it } from 'vitest';
import type { IGenreReport } from '../types';
import { genreDays, genreSeries } from './genreReport';

const genre = (name: string, days: [string, number][]): IGenreReport['genres'][number] => ({
  name,
  minutes: days.reduce((sum, [, minutes]) => sum + minutes, 0),
  titleCount: 1,
  top: [],
  days: days.map(([day, minutes]) => ({ day, minutes })),
});

const drama = genre('Drama', [['2026-01-31', 30], ['2026-02-01', 10], ['2026-02-20', 5]]);
const comedy = genre('Comedy', [['2026-04-02', 60]]);

describe('genreSeries', () => {
  it('adds the days of a month in a long range', () => {
    const { labels, series } = genreSeries([drama, comedy], '2026-01-31', '2026-04-02');
    expect(labels).toHaveLength(62);
    const long = genreSeries([drama, comedy], '2026-01-01', '2026-04-02');
    expect(long.labels).toEqual(['Jan 2026', 'Feb 2026', 'Mar 2026', 'Apr 2026']);
    expect(long.series.map(({ minutes }) => minutes)).toEqual([[30, 15, 0, 0], [0, 0, 0, 60]]);
    expect(series[0].minutes[0]).toBe(30);
  });
});

describe('genreDays', () => {
  it('gives the first and the last day of all genres', () => {
    expect(genreDays([drama, comedy])).toEqual({ from: '2026-01-31', to: '2026-04-02' });
    expect(genreDays([])).toEqual({ from: undefined, to: undefined });
  });
});

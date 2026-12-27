import type { IGenreReport } from '../types';
import { chartBuckets, type DayRange } from './period';

type Genre = IGenreReport['genres'][number];

/** The number of lines that a chart can show clearly. */
export const MAX_GENRE_LINES = 5;

/** The first and the last day with time in one of the genres. */
export function genreDays(genres: Genre[]): DayRange {
  const days = genres.flatMap((genre) => genre.days.map(({ day }) => day)).sort();
  return { from: days[0], to: days[days.length - 1] };
}

/** The minutes of each genre by day, or by month for a long range. */
export function genreSeries(genres: Genre[], from: string, to: string) {
  const { buckets, keyOf } = chartBuckets(from, to);
  const series = genres.map(({ name, days }) => {
    const sums = new Map<string, number>();
    for (const { day, minutes } of days) sums.set(keyOf(day), (sums.get(keyOf(day)) ?? 0) + minutes);
    return { name, minutes: buckets.map(({ key }) => sums.get(key) ?? 0) };
  });
  return { labels: buckets.map(({ label }) => label), series };
}

import type { ReleaseReport } from '../api/trackerApi';
import { STATS_TYPES } from './statsReport';

export type ReleaseMeasure = 'titles' | 'minutes';

/** More bars are too thin to read, and one old book must not make a chart of a hundred years. */
const MAX_BARS = 40;

/** A bar for each year from the first to the last one. The years long ago share the first bar. */
export function releaseChart(rows: ReleaseReport['years'], measure: ReleaseMeasure) {
  const years = rows.map(({ year }) => year);
  const last = Math.max(...years);
  const earliest = Math.min(...years);
  const hasOlder = last - earliest >= MAX_BARS;
  /** With older titles, the bar of this year has them too. */
  const first = hasOlder ? last - MAX_BARS + 1 : earliest;
  const labels = Array.from({ length: last - first + 1 }, (_, index) => String(first + index));
  if (hasOlder) labels[0] = `Up to ${first}`;
  const series = STATS_TYPES.filter((type) => rows.some((row) => row.type === type && row[measure] > 0)).map((type) => {
    const data = labels.map(() => 0);
    for (const row of rows) if (row.type === type) data[Math.max(0, row.year - first)] += row[measure];
    return { type, data };
  });
  return { labels, series };
}

/** The release year in the middle: one half of the titles or of the time is from this year or later. */
export function middleYear(rows: ReleaseReport['years'], measure: ReleaseMeasure): number | null {
  const all = rows.reduce((sum, row) => sum + row[measure], 0);
  let sum = 0;
  for (const row of [...rows].sort((a, b) => b.year - a.year)) {
    sum += row[measure];
    if (sum > 0 && sum >= all / 2) return row.year;
  }
  return null;
}

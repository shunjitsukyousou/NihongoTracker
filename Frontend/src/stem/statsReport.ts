import { partText } from './labels';
import type { StatsDay, StatsTotals, StemStats } from './types';

export type StemMetric = 'time' | 'xp' | 'exercises' | 'reviews';

export const METRICS: { id: StemMetric; label: string }[] = [
  { id: 'time', label: 'Time' },
  { id: 'xp', label: 'XP' },
  { id: 'exercises', label: 'New exercises' },
  { id: 'reviews', label: 'Reviews' },
];

export const metricTotal = (totals: StatsTotals, metric: StemMetric) => totals[metric === 'time' ? 'minutes' : metric];

/**
 * The subjects that have the metric, the largest first. Time and XP split between subjects, so their note is
 * the part of the total. An exercise counts in full for each of its subjects, so exercises have no such part.
 */
export function rankSubjects({ days, topics, totals }: StemStats, metric: StemMetric, subjects: string[]) {
  const split = metric === 'time' ? 'subjects' : metric === 'xp' ? 'subjectXp' : null;
  const all = metricTotal(totals, metric);
  return subjects
    .map((id) => {
      if (split) {
        const value = days.reduce((sum, day) => sum + (day[split][id] ?? 0), 0);
        return { id, value, note: partText(value, all) };
      }
      const topic = topics.find((own) => own._id === id);
      if (metric === 'reviews') return { id, value: topic?.reviews ?? 0, note: '' };
      return { id, value: topic?.exercises ?? 0, note: `${partText(topic?.right ?? 0, topic?.exercises ?? 0)} right` };
    })
    .filter(({ value }) => value > 0)
    .sort((a, b) => b.value - a.value);
}

/** The sums of each year with study, the newest first. */
export function yearSums(days: StatsDay[]) {
  const years = new Map<number, { minutes: number; exercises: number; right: number }>();
  for (const { day, minutes, exercises, right } of days) {
    const year = Number(day.slice(0, 4));
    const sum = years.get(year) ?? { minutes: 0, exercises: 0, right: 0 };
    years.set(year, { minutes: sum.minutes + minutes, exercises: sum.exercises + exercises, right: sum.right + right });
  }
  return [...years].map(([year, sums]) => ({ year, ...sums })).sort((a, b) => b.year - a.year);
}

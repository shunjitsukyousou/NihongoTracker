import { addDays, weekStart, type DayRule } from '../stem/studyDays';
import type { ILog } from '../types';
import { chartBuckets, countDays, dayText, type Bucket, type DayRange } from './period';
import { logsByPass } from './repeats';
import { titleDays, type TitleDay } from './titleDays';

export type TitleMeasure = 'chars' | 'episodes' | 'pages' | 'time' | 'xp';

/** The natural amounts of a title come first. */
const MEASURES: TitleMeasure[] = ['chars', 'episodes', 'pages', 'time', 'xp'];
/** More days show as weeks. */
const MAX_DAYS = 62;
/** About half a year. More days show as months. */
const MAX_WEEK_DAYS = 183;

/** The amount of a day. The time is in hours, so the axis gets round steps. */
export const amountOf = (day: TitleDay, measure: TitleMeasure) => (measure === 'time' ? day.minutes / 60 : day[measure]);

export interface TitlePass {
  pass: number;
  /** Only when the logs have more than one language. */
  language?: string;
  days: TitleDay[];
}

/** The days of a title for each pass of each language, with the range of all of them. Null without a day. */
export function titleChart(logs: ILog[], rule: DayRule) {
  const { days, undated } = titleDays(logs, rule);
  if (!days.length) return null;
  const passes: TitlePass[] = logsByPass(logs.filter((log) => !log.unknownDate)).map(({ logs: own, ...pass }) => ({
    ...pass,
    days: titleDays(own, rule).days,
  }));
  const daysWith = (measure: TitleMeasure) => days.filter((day) => amountOf(day, measure) > 0).length;
  const measures = MEASURES.filter((measure) => daysWith(measure) > 0);
  // A few logs with characters say little about a title that has only times on the other days.
  const usual = measures.find((measure) => daysWith(measure) * 2 >= days.length) ?? measures[0];
  return { days, passes, undated, measures, usual, from: days[0].day, to: days[days.length - 1].day };
}

export type ChartUnit = 'day' | 'week' | 'month';

export interface TitleBucket extends Bucket {
  /** Such as "Week of Dec 21, 2026". */
  name: string;
  range: Required<DayRange>;
}

const lastOfMonth = (month: string) => {
  const [year, number] = month.split('-').map(Number);
  return `${month}-${new Date(year, number, 0).getDate()}`;
};

/** The parts of the chart in the smallest unit that fits the range, also the empty ones. */
export function titleBuckets({ from, to }: Required<DayRange>, rule: Pick<DayRule, 'weekStartsOn'>) {
  const count = countDays(from, to);
  const unit: ChartUnit = count <= MAX_DAYS ? 'day' : count <= MAX_WEEK_DAYS ? 'week' : 'month';
  if (unit === 'week') {
    const keyOf = (day: string) => weekStart(day, rule);
    const buckets: TitleBucket[] = [];
    for (let key = keyOf(from); key <= to; key = addDays(key, 7)) {
      const name = dayText(key);
      buckets.push({ key, label: name.split(',')[0], name: `Week of ${name}`, range: { from: key, to: addDays(key, 6) } });
    }
    return { unit, buckets, keyOf };
  }
  const { buckets, keyOf } = chartBuckets(from, to);
  return {
    unit,
    keyOf,
    buckets: buckets.map((bucket): TitleBucket =>
      unit === 'day'
        ? { ...bucket, name: dayText(bucket.key), range: { from: bucket.key, to: bucket.key } }
        : { ...bucket, name: bucket.label, range: { from: `${bucket.key}-01`, to: lastOfMonth(bucket.key) } },
    ),
  };
}

/** The sum of each part of the chart. */
export function bucketSums(days: TitleDay[], measure: TitleMeasure, { buckets, keyOf }: Pick<ReturnType<typeof titleBuckets>, 'buckets' | 'keyOf'>) {
  const sums = new Map<string, number>();
  for (const day of days) sums.set(keyOf(day.day), (sums.get(keyOf(day.day)) ?? 0) + amountOf(day, measure));
  return buckets.map(({ key }) => sums.get(key) ?? 0);
}

/** The total up to each day of a range. Null before the first day of the pass and after its last one. */
export function runningTotal(days: TitleDay[], measure: TitleMeasure, { from, to }: Required<DayRange>): (number | null)[] {
  const byDay = new Map(days.map((day) => [day.day, amountOf(day, measure)]));
  const [first, last] = [days[0].day, days[days.length - 1].day];
  const totals: (number | null)[] = [];
  let total = 0;
  for (let day = from; day <= to; day = addDays(day, 1)) {
    total += byDay.get(day) ?? 0;
    totals.push(day < first || day > last ? null : total);
  }
  return totals;
}

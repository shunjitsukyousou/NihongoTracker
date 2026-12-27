import type { ISeriesTitle, ISeriesTotal } from '../types';
import { plural } from './plural';
import { hoursText } from './statsText';
import { numberWithCommas } from './utils';

/** The amounts that a title or a series has, such as "2.5 h" and "9,000 characters". */
export function amountTexts(total: ISeriesTotal): string[] {
  const count = (value: number, one: string, many: string) => (value > 0 ? `${numberWithCommas(value)} ${plural(value, one, many)}` : '');
  return [
    total.minutes > 0 ? hoursText(total.minutes) : '',
    count(total.chars, 'character', 'characters'),
    count(total.episodes, 'episode', 'episodes'),
    count(total.pages, 'page', 'pages'),
  ].filter(Boolean);
}

/** The time of each type. The type with the most time comes first. */
export function timeByType(titles: ISeriesTitle[]): Array<{ type: ISeriesTitle['type']; minutes: number; titles: number }> {
  const sums = new Map<ISeriesTitle['type'], { minutes: number; titles: number }>();
  for (const { type, total } of titles) {
    const sum = sums.get(type) ?? { minutes: 0, titles: 0 };
    sums.set(type, { minutes: sum.minutes + total.minutes, titles: sum.titles + 1 });
  }
  return [...sums].map(([type, sum]) => ({ type, ...sum })).sort((a, b) => b.minutes - a.minutes || b.titles - a.titles);
}

/** The title that names the series: the one with the most time, or the one of the address without any time. */
export function namingTitle(titles: ISeriesTitle[], contentId: string): ISeriesTitle | undefined {
  const most = titles.reduce<ISeriesTitle | undefined>(
    (best, title) => (title.total.minutes > (best?.total.minutes ?? 0) ? title : best),
    undefined
  );
  return most ?? titles.find((title) => title.contentId === contentId) ?? titles[0];
}

import type { PlanItem, PlannedItem, TimetableDay } from '../api/studyApi';
import type { NextTitle } from '../api/upNextApi';
import type { StemGoal } from '../stem/types';
import type { IImmersionForecast } from '../types';
import { languageName } from './immersionLanguages';
import { getLogTypeLabel } from './logTypes';
import { getMediaDisplayTitle } from './mediaTitle';
import { getLocale } from './timezone';

/** The days in the order of the week of the user. 0 is Sunday. */
export const weekdays = (weekStartsOn: 0 | 1): number[] => Array.from({ length: 7 }, (_, index) => (index + weekStartsOn) % 7);

/** Such as "Mon". The first of March 2026 is a Sunday. */
export const weekdayName = (day: number, weekday: 'short' | 'long' = 'short') =>
  new Date(2026, 2, 1 + day).toLocaleDateString(getLocale(), { weekday });

/** Such as "Mon, Wed" or "Each day". */
export function daysText(days: number[], weekStartsOn: 0 | 1): string {
  if (days.length === 7) return 'Each day';
  return weekdays(weekStartsOn).filter((day) => days.includes(day)).map((day) => weekdayName(day)).join(', ');
}

/** What an item counts, in words. */
export function itemName(item: PlannedItem): string {
  if (item.stem) return item.name ?? 'STEM';
  const type = item.type && (getLogTypeLabel(item.type) ?? item.type);
  if (item.mediaId) return getMediaDisplayTitle(item.media, type || undefined);
  if (item.language) return type ? `${type} in ${languageName(item.language)}` : languageName(item.language);
  return type ?? 'All languages';
}

/** The type of a title, which its name does not say. */
export const itemType = (item: PlannedItem) => (item.mediaId && item.type ? getLogTypeLabel(item.type) : undefined);

/** The items of the days until today. An item of today counts only when it is done, because the day is not over. */
export function keptSoFar(days: TimetableDay[], today: string): { kept: number; planned: number } {
  const past = days.filter(({ day }) => day <= today).flatMap(({ day, items }) => items.filter(({ isKept }) => isKept || day < today));
  return { kept: past.filter(({ isKept }) => isKept).length, planned: past.length };
}

/** An amount that a plan of the owner needs each day. */
export interface Offer {
  key: string;
  /** The title, the resource, or the topic. */
  name: string;
  /** The last day of the plan. */
  until: string;
  item: Omit<PlannedItem, 'id' | 'days'>;
}

/** The daily amounts of the Immersion Planner and of the STEM goals with a date, without the ones in the timetable. */
export function planOffers(
  forecasts: IImmersionForecast[],
  goals: StemGoal[],
  topicName: (id: string) => string | undefined,
  plan: PlanItem[]
): Offer[] {
  const titles = forecasts.flatMap(({ _id, mediaId, mediaType, mediaTitle, targetDate, progress }): Offer[] => {
    const isPlanned = plan.some((item) => item.mediaId === mediaId && item.type === mediaType);
    if (isPlanned || !progress.estimatedMinutes || progress.remainingDays < 1) return [];
    const minutes = Math.min(Math.ceil(progress.estimatedMinutes / progress.remainingDays), 24 * 60);
    const media = { type: mediaType, contentId: mediaId, title: { contentTitleNative: mediaTitle } } as NextTitle;
    return [{ key: _id, name: mediaTitle, until: targetDate.slice(0, 10), item: { minutes, type: mediaType, mediaId, media } }];
  });
  const stem = goals.flatMap(({ _id, metric, topic, resource, resourceTitle, dates }): Offer[] => {
    const isPlanned = plan.some((item) => item.stem && (resource ? item.resource === resource : item.topic === (topic ?? undefined) && !item.resource));
    if (isPlanned || metric !== 'minutes' || !dates?.perDay) return [];
    const name = resource ? resourceTitle : topic ? topicName(topic) : 'STEM';
    if (!name) return [];
    const minutes = Math.min(dates.perDay, 24 * 60);
    return [{ key: _id, name, until: dates.end, item: { minutes, stem: true, topic: topic ?? undefined, resource: resource ?? undefined, name } }];
  });
  return [...titles, ...stem];
}

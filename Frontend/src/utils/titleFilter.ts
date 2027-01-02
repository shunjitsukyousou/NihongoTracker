import type { IMediaDocument } from '../types';
import { getMediaStatus, type StatusFilter } from './immersionList';
import { JAPANESE } from './immersionLanguages';
import { withTrack } from './repeats';

/** The order of the sections. The titles that the owner reads or watches now come first. */
export const STATUS_ORDER: StatusFilter[] = ['in_progress', 'planning', 'paused', 'completed', 'dropped', 'unset'];

export const LISTED_TYPES = ['vn', 'anime', 'manga', 'light-novel', 'book', 'reading', 'tv show', 'movie', 'game', 'video'] as const;
export type ListedType = (typeof LISTED_TYPES)[number];

export const ALL = 'all';

/** The chosen values of the immersion list. */
export interface TitleFilter {
  status: StatusFilter | typeof ALL;
  type: ListedType | typeof ALL;
  language: string;
}

export const DEFAULT_TITLE_FILTER: TitleFilter = { status: 'in_progress', type: ALL, language: ALL };
export const WHOLE_LIST: TitleFilter = { status: ALL, type: ALL, language: ALL };

/** Reads the filter from the address. An old address can have more than one value, and then reads as the default. */
export function readTitleFilter(params: URLSearchParams): TitleFilter {
  const status = params.get('progress') as TitleFilter['status'];
  const type = params.get('type') as ListedType;
  return {
    status: status === ALL || STATUS_ORDER.includes(status) ? status : DEFAULT_TITLE_FILTER.status,
    type: LISTED_TYPES.includes(type) ? type : ALL,
    language: params.get('language') || ALL,
  };
}

/** Adds only the values that are not the default. */
export function writeTitleFilter(params: URLSearchParams, { status, type, language }: TitleFilter) {
  if (status !== DEFAULT_TITLE_FILTER.status) params.set('progress', status);
  if (type !== ALL) params.set('type', type);
  if (language !== ALL) params.set('language', language);
}

/** The languages in which the owner has the title. */
export function titleLanguages(media: IMediaDocument): string[] {
  return media.tracks?.map(({ language }) => language)
    ?? [media.trackLanguage ?? media.logLanguage ?? media.originalLanguage ?? JAPANESE];
}

/** The titles of the filter. With a language, each title has its status in this language. */
export function filterTitles<T extends IMediaDocument>(media: T[], { status, type, language }: TitleFilter): T[] {
  const inLanguage = language === ALL
    ? media
    : media.filter((item) => titleLanguages(item).includes(language)).map((item) => withTrack(item, language));
  return inLanguage.filter(
    (item) => (type === ALL || item.type === type) && (status === ALL || getMediaStatus(item) === status),
  );
}

/** The sections of the list, without the empty ones. The titles keep their order. */
export function titlesByStatus<T extends IMediaDocument>(media: T[]): { status: StatusFilter; titles: T[] }[] {
  return STATUS_ORDER.map((status) => ({ status, titles: media.filter((item) => getMediaStatus(item) === status) }))
    .filter(({ titles }) => titles.length > 0);
}

import type { IBrowseItem, MangaValueKind } from '../api/browseApi';
import { LEVEL_LABELS, type Difficulty } from '../constants/browse';
import {
  filledFields,
  genresIn,
  joinValues,
  keysOf,
  listOf,
  readYear,
  valuesIn,
  withChosen,
  writeValue,
  type ChosenValue,
  type ChosenValues,
} from './browseFilters';
import { plural } from './plural';

/** Manga and light novels have the same filters. */
export type MangaType = 'manga' | 'light-novel';
export type MangaStatus = 'finished' | 'ongoing' | 'cancelled';
export type MangaVolumes = 'short' | 'middle' | 'long';

export interface MangaFilters {
  q: string;
  /** Genres are tags too. */
  values: Record<MangaValueKind, ChosenValues>;
  statuses: MangaStatus[];
  volumes: MangaVolumes[];
  levels: Difficulty[];
  from?: number;
  to?: number;
  isAdult: boolean;
  sort?: MangaSort;
}

export const MANGA_KINDS: MangaValueKind[] = ['tags', 'authors'];
export const STATUS_LABELS: Record<MangaStatus, string> = { finished: 'Finished', ongoing: 'Ongoing', cancelled: 'Cancelled' };
export const VOLUME_LABELS: Record<MangaVolumes, string> = { short: 'Up to 10', middle: '11 to 30', long: 'Over 30' };
export const MANGA_SORT_LABELS = {
  relevance: 'Relevance',
  popular: 'Popular',
  rated: 'Top rated',
  newest: 'Newest',
  trending: 'Trending',
  easiest: 'Easiest',
  hardest: 'Hardest',
};
export type MangaSort = keyof typeof MANGA_SORT_LABELS;
/** Jiten gives these, and it has only Japanese titles. */
export const MANGA_JITEN_SORTS: MangaSort[] = ['easiest', 'hardest'];

/** Reads the address. Links to one genre, tag, or year of other pages work too. */
export function readMangaFilters(params: URLSearchParams): MangaFilters {
  const q = params.get('q') ?? '';
  const sort = keysOf(MANGA_SORT_LABELS).find((known) => known === params.get('sort'));
  const year = readYear(params.get('year'));
  return {
    q,
    values: { tags: [...genresIn(params), ...valuesIn(params, 'tags')], authors: valuesIn(params, 'authors') },
    statuses: listOf(params.get('status'), keysOf(STATUS_LABELS)),
    volumes: listOf(params.get('volumes'), keysOf(VOLUME_LABELS)),
    levels: listOf(params.get('levels'), keysOf(LEVEL_LABELS)),
    from: readYear(params.get('from')) ?? year,
    to: readYear(params.get('to')) ?? year,
    isAdult: params.get('age') === 'adult' || params.get('adult') === 'true',
    sort: sort === 'relevance' && !q ? undefined : sort,
  };
}

function fieldsOf(filters: MangaFilters, write: (value: ChosenValue) => string): Record<string, string> {
  return filledFields([
    ['q', filters.q],
    ...MANGA_KINDS.flatMap((kind): [string, string][] => [
      [kind, joinValues(filters.values[kind], true, write)],
      [`not-${kind}`, joinValues(filters.values[kind], false, write)],
    ]),
    ['status', filters.statuses.join(',')],
    ['volumes', filters.volumes.join(',')],
    ['levels', filters.levels.join(',')],
    ['from', filters.from],
    ['to', filters.to],
    ['age', filters.isAdult ? 'adult' : undefined],
    ['sort', filters.sort],
  ]);
}

export const mangaAddress = (type: MangaType, filters: MangaFilters) =>
  new URLSearchParams({ types: type, ...fieldsOf(filters, writeValue) });

/** The parameters for the server. An author has an ID, and a tag has only its name. */
export function mangaRequest(filters: MangaFilters, language?: string): Record<string, string> {
  const fields = fieldsOf(filters, (value) => value.id ?? value.name);
  return language ? { ...fields, language } : fields;
}

/** Without a filter, the page shows the rows of popular titles. */
export const hasMangaFilters = (filters: MangaFilters) => Object.keys(fieldsOf(filters, writeValue)).length > 0;

export const withoutMangaFilters = () => readMangaFilters(new URLSearchParams());

export function withMangaValue(
  filters: MangaFilters,
  kind: MangaValueKind,
  value: ChosenValue,
  isWanted?: boolean,
): MangaFilters {
  return { ...filters, values: { ...filters.values, [kind]: withChosen(filters.values[kind], value, isWanted) } };
}

/** The number of volumes of a title on its card. AniList has it only for a finished title. */
export function volumesText({ volumes, isOngoing }: {
  volumes?: IBrowseItem['volumes'];
  isOngoing?: IBrowseItem['isOngoing'];
}): string | null {
  if (volumes) return `${volumes} ${plural(volumes, 'volume', 'volumes')}`;
  return isOngoing ? 'Ongoing' : null;
}

import type { IBrowseItem, VnValueKind } from '../api/browseApi';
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

export const VALUE_KINDS: VnValueKind[] = ['tags', 'developers', 'writers', 'traits'];

export type VnSort = 'relevance' | 'popular' | 'rated' | 'newest' | 'trending' | 'easiest' | 'hardest';
export type VnVoicing = 'full' | 'partial' | 'ero' | 'none';
export type VnAge = 'all' | 'adult';

export interface VnFilters {
  q: string;
  values: Record<VnValueKind, ChosenValues>;
  lengths: string[];
  /** No value means any voicing. */
  voiced: VnVoicing[];
  levels: Difficulty[];
  from?: number;
  to?: number;
  age?: VnAge;
  sort?: VnSort;
}

export const LENGTH_LABELS: Record<string, string> = {
  1: 'Under 2 h',
  2: '2 to 10 h',
  3: '10 to 30 h',
  4: '30 to 50 h',
  5: 'Over 50 h',
};
export const VOICING_LABELS: Record<VnVoicing, string> = {
  full: 'Fully voiced',
  partial: 'Partially voiced',
  ero: 'Only ero scenes voiced',
  none: 'Not voiced',
};
export const AGE_LABELS: Record<VnAge, string> = { all: 'All ages', adult: '18+' };
export const VN_SORT_LABELS: Record<VnSort, string> = {
  relevance: 'Relevance',
  popular: 'Popular',
  rated: 'Top rated',
  newest: 'Newest',
  trending: 'Trending',
  easiest: 'Easiest',
  hardest: 'Hardest',
};
/** Jiten gives these, and it has only Japanese titles. */
export const JITEN_SORTS: VnSort[] = ['trending', 'easiest', 'hardest'];

const DEFAULT_VOICED: VnVoicing[] = ['full'];
const ANY_VOICING = 'any';

/** Reads the address. Links to one genre, tag, or year of other pages work too. */
export function readVnFilters(params: URLSearchParams): VnFilters {
  const q = params.get('q') ?? '';
  const sort = keysOf(VN_SORT_LABELS).find((known) => known === params.get('sort'));
  const age = keysOf(AGE_LABELS).find((known) => known === params.get('age'));
  const year = readYear(params.get('year'));
  const voiced = params.get('voiced');
  return {
    q,
    values: {
      tags: [...genresIn(params), ...valuesIn(params, 'tags')],
      developers: valuesIn(params, 'developers'),
      writers: valuesIn(params, 'writers'),
      traits: valuesIn(params, 'traits'),
    },
    lengths: listOf(params.get('length'), keysOf(LENGTH_LABELS)),
    voiced: voiced ? listOf(voiced, keysOf(VOICING_LABELS)) : DEFAULT_VOICED,
    levels: listOf(params.get('levels'), keysOf(LEVEL_LABELS)),
    from: readYear(params.get('from')) ?? year,
    to: readYear(params.get('to')) ?? year,
    age: params.get('adult') === 'true' ? 'adult' : age,
    sort: sort === 'relevance' && !q ? undefined : sort,
  };
}

const isDefaultVoicing = (voiced: VnVoicing[]) => voiced.join() === DEFAULT_VOICED.join();

function fieldsOf(filters: VnFilters, write: (value: ChosenValue) => string): Record<string, string> {
  return filledFields([
    ['q', filters.q],
    ...VALUE_KINDS.flatMap((kind): [string, string][] => [
      [kind, joinValues(filters.values[kind], true, write)],
      [`not-${kind}`, joinValues(filters.values[kind], false, write)],
    ]),
    ['length', filters.lengths.join(',')],
    ['levels', filters.levels.join(',')],
    ['from', filters.from],
    ['to', filters.to],
    ['age', filters.age],
    ['sort', filters.sort],
  ]);
}

export function vnAddress(filters: VnFilters): URLSearchParams {
  const address = new URLSearchParams({ types: 'vn', ...fieldsOf(filters, writeValue) });
  if (!isDefaultVoicing(filters.voiced)) address.set('voiced', filters.voiced.join(',') || ANY_VOICING);
  return address;
}

/** The parameters for the server, which needs no name of a value with an ID. */
export function vnRequest(filters: VnFilters, language?: string): Record<string, string> {
  const fields = fieldsOf(filters, (value) => value.id ?? value.name);
  if (filters.voiced.length) fields.voiced = filters.voiced.join(',');
  if (language) fields.language = language;
  return fields;
}

/** Without a filter, the page shows the rows of popular titles. They know one voicing or any. */
export function hasVnFilters(filters: VnFilters): boolean {
  return filters.voiced.length > 1 || Object.keys(fieldsOf(filters, writeValue)).length > 0;
}

export function withValue(filters: VnFilters, kind: VnValueKind, value: ChosenValue, isWanted?: boolean): VnFilters {
  return { ...filters, values: { ...filters.values, [kind]: withChosen(filters.values[kind], value, isWanted) } };
}

export const withoutVnFilters = (): VnFilters => ({
  ...readVnFilters(new URLSearchParams()),
  voiced: [],
});

/** The play time of a VN on its card. */
export function vnLength({ minutes, length }: Pick<IBrowseItem, 'minutes' | 'length'>): string | null {
  if (minutes) return minutes < 60 ? `${Math.round(minutes)} min` : `${Math.round(minutes / 60)} h`;
  return length ? (LENGTH_LABELS[length] ?? null) : null;
}

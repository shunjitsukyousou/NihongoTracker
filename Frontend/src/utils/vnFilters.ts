import { TAG_SEPARATOR, type IBrowseItem, type VnValueKind } from '../api/browseApi';
import type { Difficulty } from '../constants/browse';

export const VALUE_KINDS: VnValueKind[] = ['tags', 'developers', 'writers', 'traits'];

/** A link from the page of a title has only the name of a tag, and the server finds its ID. */
export interface VnValue {
  id?: string;
  name: string;
}

/** `true` wants a value, and `false` leaves out the VNs that have it. */
export type VnValues = { value: VnValue; isWanted: boolean }[];

export type VnSort = 'relevance' | 'popular' | 'rated' | 'newest' | 'trending' | 'easiest' | 'hardest';
export type VnVoicing = 'full' | 'partial' | 'ero' | 'none';
export type VnAge = 'all' | 'adult';

export interface VnFilters {
  q: string;
  values: Record<VnValueKind, VnValues>;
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
export const LEVEL_LABELS: Record<Difficulty, string> = {
  beginner: 'Beginner',
  intermediate: 'Intermediate',
  advanced: 'Advanced',
  expert: 'Expert',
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
const FIRST_YEAR = 1970;

const keysOf = <T extends string>(labels: Record<T, string>) => Object.keys(labels) as T[];

function listOf<T extends string>(text: string | null, allowed: T[]): T[] {
  const chosen = (text ?? '').split(',');
  return allowed.filter((value) => chosen.includes(value));
}

export function readYear(text: string | null): number | undefined {
  const year = Number(text);
  return /^\d{4}$/.test(text ?? '') && year >= FIRST_YEAR ? year : undefined;
}

export const isSameValue = (a: VnValue, b: VnValue) =>
  a.id && b.id ? a.id === b.id : a.name.toLowerCase() === b.name.toLowerCase();

function readValues(text: string | null, isWanted: boolean): VnValues {
  const parts = (text ?? '').split(TAG_SEPARATOR).filter(Boolean);
  return parts.map((part) => {
    const known = part.match(/^([gpsi]\d+):(.+)$/);
    return { value: known ? { id: known[1], name: known[2] } : { name: part }, isWanted };
  });
}

const writeValue = ({ id, name }: VnValue) => {
  const safeName = name.split(TAG_SEPARATOR).join(' ');
  return id ? `${id}:${safeName}` : safeName;
};

const joinValues = (values: VnValues, isWanted: boolean, write: (value: VnValue) => string) =>
  values.filter((chosen) => chosen.isWanted === isWanted).map((chosen) => write(chosen.value)).join(TAG_SEPARATOR);

/** Reads the address. Links to one genre, tag, or year of other pages work too. */
export function readVnFilters(params: URLSearchParams): VnFilters {
  const values = (kind: VnValueKind) => [
    ...readValues(params.get(kind), true),
    ...readValues(params.get(`not-${kind}`), false),
  ];
  const q = params.get('q') ?? '';
  const sort = keysOf(VN_SORT_LABELS).find((known) => known === params.get('sort'));
  const age = keysOf(AGE_LABELS).find((known) => known === params.get('age'));
  const year = readYear(params.get('year'));
  const voiced = params.get('voiced');
  const genres = readValues((params.get('genres') ?? '').split(',').join(TAG_SEPARATOR), true);
  return {
    q,
    values: {
      tags: [...genres, ...values('tags')],
      developers: values('developers'),
      writers: values('writers'),
      traits: values('traits'),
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

function fieldsOf(filters: VnFilters, write: (value: VnValue) => string): Record<string, string> {
  const fields: [string, string | number | undefined][] = [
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
  ];
  return Object.fromEntries(fields.filter(([, value]) => value).map(([name, value]) => [name, String(value)]));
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

/** Chooses a value, or takes it off when `isWanted` is undefined. */
export function withValue(filters: VnFilters, kind: VnValueKind, value: VnValue, isWanted?: boolean): VnFilters {
  const chosen = filters.values[kind];
  const place = chosen.findIndex((other) => isSameValue(other.value, value));
  const next = isWanted === undefined ? [] : [{ value, isWanted }];
  const values = place < 0 ? [...chosen, ...next] : [...chosen.slice(0, place), ...next, ...chosen.slice(place + 1)];
  return { ...filters, values: { ...filters.values, [kind]: values } };
}

export const withToggled = <T,>(chosen: T[], value: T): T[] =>
  chosen.includes(value) ? chosen.filter((other) => other !== value) : [...chosen, value];

export const withoutVnFilters = (): VnFilters => ({
  ...readVnFilters(new URLSearchParams()),
  voiced: [],
});

/** The play time of a VN on its card. */
export function vnLength({ minutes, length }: Pick<IBrowseItem, 'minutes' | 'length'>): string | null {
  if (minutes) return minutes < 60 ? `${Math.round(minutes)} min` : `${Math.round(minutes / 60)} h`;
  return length ? (LENGTH_LABELS[length] ?? null) : null;
}

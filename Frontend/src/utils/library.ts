import type { ILibraryEntry } from '../api/libraryApi';
import { CUSTOM_PROGRAM, type IDisk, type IProgramOnDisk, type ProgramType } from '../api/programsApi';
import { sizeText } from './gamesOnDisk';
import { getMediaDisplayTitle } from './mediaTitle';
import { LISTED_TYPES } from './titleFilter';

/** An entry with what the disk has of its program. Before the check, this is not there. */
export interface LibraryItem extends ILibraryEntry {
  bytes?: number | null;
  folder?: string | null;
  isFinished?: boolean;
}

/** The sections of the library: on this computer, only on another one, or on none. */
export const LIBRARY_PLACES = ['here', 'there', 'none'] as const;
export type LibraryPlace = (typeof LIBRARY_PLACES)[number];

const WHERES = [...LIBRARY_PLACES, 'finished', 'missing', 'all'] as const;
export type LibraryWhere = (typeof WHERES)[number];
const TYPES: ProgramType[] = [...LISTED_TYPES, CUSTOM_PROGRAM];

export const LIBRARY_SORTS = [
  { value: 'launched', label: 'Last launched' },
  { value: 'size', label: 'Largest first' },
  { value: 'name', label: 'Name' },
] as const;
export type LibrarySort = (typeof LIBRARY_SORTS)[number]['value'];

export interface LibraryFilter {
  where: LibraryWhere;
  type: ProgramType | 'all';
}

export const WHOLE_LIBRARY: LibraryFilter = { where: 'all', type: 'all' };

export const placeOf = ({ program, computers }: ILibraryEntry): LibraryPlace =>
  program ? 'here' : computers.length > 0 ? 'there' : 'none';

const isLost = ({ state }: { state?: IProgramOnDisk['state'] }) => state === 'missing' || state === 'away';

/** A drive that is not connected can come back, so its program keeps its button. */
export const canLaunch = ({ program, state }: ILibraryEntry) => program !== null && state !== 'missing';

const passes: Record<LibraryWhere, (item: LibraryItem) => boolean> = {
  here: (item) => placeOf(item) === 'here',
  there: (item) => placeOf(item) === 'there',
  none: (item) => placeOf(item) === 'none',
  finished: (item) => Boolean(item.isFinished) && !isLost(item),
  missing: isLost,
  all: () => true,
};

export function withDisk(entries: ILibraryEntry[], disk: IDisk | undefined): LibraryItem[] {
  const onDisk = new Map(disk?.programs.map((item) => [item._id, item]));
  return entries.map((entry) => {
    const item = entry.program ? onDisk.get(entry.program._id) : undefined;
    return item ? { ...entry, state: item.state, bytes: item.bytes, folder: item.folder, isFinished: item.isFinished } : entry;
  });
}

export const filterLibrary = (items: LibraryItem[], { where, type }: LibraryFilter) =>
  items.filter((item) => passes[where](item) && (type === 'all' || item.type === type));

/** The server gives the last launched entries first. */
export function sortLibrary(items: LibraryItem[], sort: LibrarySort): LibraryItem[] {
  if (sort === 'size') return [...items].sort((a, b) => (b.bytes ?? -1) - (a.bytes ?? -1));
  if (sort === 'name')
    return [...items].sort((a, b) => getMediaDisplayTitle(a.media).localeCompare(getMediaDisplayTitle(b.media), 'ja'));
  return items;
}

/** The space of the entries. Two programs can share a folder, and a folder can be in another one. */
export function totalBytes(items: LibraryItem[]): number {
  const folders = new Map(items.flatMap(({ folder, bytes }) => (folder && bytes ? [[folder, bytes] as const] : [])));
  const isInside = (folder: string) =>
    [...folders.keys()].some((other) => folder.length > other.length && folder.startsWith(other) && /[\\/]/.test(folder[other.length] + other.slice(-1)));
  return [...folders].reduce((sum, [folder, bytes]) => sum + (isInside(folder) ? 0 : bytes), 0);
}

/** The server finds the titles of the library by all their names, but it does not know a name of the owner. */
export function hasName({ media }: ILibraryEntry, search: string): boolean {
  const plain = (text: string | null | undefined) => (text ?? '').normalize('NFKC').toLowerCase();
  const { contentTitleNative, contentTitleRomaji, contentTitleEnglish } = media.title;
  return [contentTitleNative, contentTitleRomaji, contentTitleEnglish].some((name) => plain(name).includes(plain(search.trim())));
}

export type LinkKind = 'none' | 'page' | 'magnet' | 'wrong';

/** The server checks the link again. */
export function linkKind(link: string | null | undefined): LinkKind {
  const text = link?.trim();
  if (!text) return 'none';
  if (/^magnet:\?\S+$/i.test(text)) return 'magnet';
  return /^https?:\/\/[^\s/]+\S*$/i.test(text) ? 'page' : 'wrong';
}

const names = (computers: string[]) =>
  computers.length < 2 ? computers.join('') : `${computers.slice(0, -1).join(', ')} and ${computers[computers.length - 1]}`;

/** Where the program of an entry is, such as "4.2 GB, also on Laptop". */
export function whereText(item: LibraryItem): { text: string; isWarning: boolean } {
  if (item.state === 'missing') return { text: 'Program not found', isWarning: true };
  if (item.state === 'away') return { text: 'Drive not connected', isWarning: true };
  const others = names(item.computers);
  if (!item.program) return { text: others ? `On ${others}` : 'Not installed', isWarning: false };
  const here = typeof item.bytes === 'number' ? sizeText(item.bytes) : 'On this computer';
  return { text: others ? `${here}, also on ${others}` : here, isWarning: false };
}

/** The name of the section for the entries that only other computers have. */
export function thereLabel(items: ILibraryEntry[]): string {
  const computers = new Set(items.filter((item) => placeOf(item) === 'there').flatMap((item) => item.computers));
  return computers.size === 1 ? `Only on ${[...computers][0]}` : 'Only on other computers';
}

/** The types of the entries. The names of the owner come last. */
export function libraryTypes(items: ILibraryEntry[], chosen: LibraryFilter['type']): ProgramType[] {
  const types = new Set(items.map(({ type }) => type));
  if (chosen !== 'all') types.add(chosen);
  return [...types].sort((a, b) => Number(a === CUSTOM_PROGRAM) - Number(b === CUSTOM_PROGRAM) || b.localeCompare(a));
}

export interface LibraryAddress extends LibraryFilter {
  search: string;
  sort: LibrarySort;
  isList: boolean;
}

export function readLibraryAddress(params: URLSearchParams): LibraryAddress {
  return {
    search: params.get('q') ?? '',
    where: WHERES.find((value) => value === params.get('where')) ?? 'all',
    type: TYPES.find((type) => type === params.get('type')) ?? 'all',
    sort: LIBRARY_SORTS.find(({ value }) => value === params.get('order'))?.value ?? 'launched',
    isList: params.get('view') === 'list',
  };
}

/** Adds only the values that are not the default. */
export function libraryAddress({ search, where, type, sort, isList }: LibraryAddress): string {
  const params = new URLSearchParams();
  if (search.trim()) params.set('q', search);
  if (where !== 'all') params.set('where', where);
  if (type !== 'all') params.set('type', type);
  if (sort !== 'launched') params.set('order', sort);
  if (isList) params.set('view', 'list');
  return params.toString();
}

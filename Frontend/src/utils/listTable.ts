import type { IMediaDocument } from '../types';
import { MEDIA_TYPE_LABELS } from '../constants/labels';
import { getMediaStatus, STATUS_FILTERS } from './immersionList';
import { getMediaDisplayTitle } from './mediaTitle';

type Value = string | number | null;

interface Column {
  label: string;
  /** Null is an empty cell. */
  value: (media: IMediaDocument) => Value;
  /** The first press on a column with amounts or dates shows the highest value first. */
  highestFirst?: boolean;
}

const amount = (value: number | null | undefined) => value || null;
const moment = (date: string | undefined) => (date ? Date.parse(date) : null);

/** The columns of the table of all titles. The export uses the same names. */
export const LIST_COLUMNS = {
  title: { label: 'Title', value: (media) => getMediaDisplayTitle(media, '') || null },
  type: { label: 'Type', value: (media) => MEDIA_TYPE_LABELS[media.type] },
  status: {
    label: 'Status',
    value: (media) => {
      const status = getMediaStatus(media);
      return status === 'unset' ? null : STATUS_FILTERS.indexOf(status);
    },
  },
  score: { label: 'Score', value: (media) => amount(media.score), highestFirst: true },
  speed: { label: 'Characters per hour', value: (media) => amount(media.charsPerHour), highestFirst: true },
  hours: { label: 'Hours', value: (media) => amount(media.allMinutes), highestFirst: true },
  characters: { label: 'Characters', value: (media) => amount(media.allChars), highestFirst: true },
  known: { label: 'Known words', value: (media) => media.knownWords ?? null, highestFirst: true },
  first: { label: 'First log', value: (media) => moment(media.firstLogDate), highestFirst: true },
  last: { label: 'Last log', value: (media) => moment(media.lastLogDate), highestFirst: true },
} satisfies Record<string, Column>;

export type ListColumn = keyof typeof LIST_COLUMNS;
export const LIST_COLUMN_IDS = Object.keys(LIST_COLUMNS) as ListColumn[];

export interface ListSort {
  column: ListColumn;
  descending: boolean;
}

/** The columns to show. The known words need the Anki cards, so many lists do not have them. */
export function shownColumns(media: IMediaDocument[], sorted: ListColumn): ListColumn[] {
  const hasKnown = sorted === 'known' || media.some((item) => typeof item.knownWords === 'number');
  return LIST_COLUMN_IDS.filter((column) => column !== 'known' || hasKnown);
}

export const DEFAULT_LIST_SORT: ListSort = { column: 'title', descending: false };

const columnOf = (id: ListColumn): Column => LIST_COLUMNS[id];

/** The order after a press on a column. A second press turns it around. */
export function nextListSort(sort: ListSort, column: ListColumn): ListSort {
  if (sort.column === column) return { column, descending: !sort.descending };
  return { column, descending: columnOf(column).highestFirst ?? false };
}

/** Reads an address value such as `hours.desc`. */
export function parseListSort(text: string | null): ListSort {
  const [column, direction] = (text ?? '').split('.');
  if (!LIST_COLUMN_IDS.includes(column as ListColumn)) return DEFAULT_LIST_SORT;
  return { column: column as ListColumn, descending: direction === 'desc' };
}

export const listSortText = (sort: ListSort) => `${sort.column}.${sort.descending ? 'desc' : 'asc'}`;

function compare(a: string | number, b: string | number) {
  return typeof a === 'number' && typeof b === 'number' ? a - b : String(a).localeCompare(String(b));
}

/** Titles without a value come last in both directions. Equal values keep the order of the titles. */
export function sortTitles<T extends IMediaDocument>(media: T[], { column, descending }: ListSort): T[] {
  const { value } = columnOf(column);
  const rows = media.map((item) => ({ item, value: value(item), title: getMediaDisplayTitle(item, '') }));
  rows.sort((a, b) => {
    if (a.value === null || b.value === null) {
      return Number(a.value === null) - Number(b.value === null) || a.title.localeCompare(b.title);
    }
    const order = compare(a.value, b.value);
    return (descending ? -order : order) || a.title.localeCompare(b.title);
  });
  return rows.map(({ item }) => item);
}

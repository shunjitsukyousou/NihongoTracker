import type { TitleChange } from '../api/trackerApi';

/** The fields that the update shows with their values, in this order. */
const LABELS: Record<string, string> = {
  contentTitleNative: 'Original title',
  contentTitleRomaji: 'Romaji title',
  contentTitleEnglish: 'English title',
  episodes: 'Episodes',
  episodeDuration: 'Minutes per episode',
  runtime: 'Minutes',
  volumes: 'Volumes',
  chapters: 'Chapters',
  pageCount: 'Pages',
  authors: 'Authors',
  publishedDate: 'Published',
  releaseYear: 'Released',
  airingStartDate: 'First episode',
  airingEndDate: 'Last episode',
  isAdult: 'Adult content',
};
const PICTURES: Record<string, string> = { contentImage: 'Cover', coverImage: 'Banner' };
const DATES = ['publishedDate', 'airingStartDate', 'airingEndDate'];

export interface ChangeRow {
  label: string;
  old: string;
  new: string;
}

function valueText(field: string, value: unknown): string {
  if (value === null || value === undefined || value === '') return 'None';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (field === 'releaseYear') return String(value);
  if (typeof value === 'number') return value.toLocaleString('en-US');
  if (Array.isArray(value)) return value.length ? value.join(', ') : 'None';
  return DATES.includes(field) ? String(value).slice(0, 10) : String(value);
}

/** Sorts the changes for the page: pictures, values, and whether other details differ too. */
export function readChanges(changes: TitleChange[]) {
  const row = (label: string, { field, old, new: next }: TitleChange): ChangeRow => ({
    label,
    old: valueText(field, old),
    new: valueText(field, next),
  });
  const of = (labels: Record<string, string>) =>
    Object.entries(labels).flatMap(([field, label]) =>
      changes.filter((change) => change.field === field).map((change) => row(label, change)));
  return {
    pictures: of(PICTURES),
    values: of(LABELS),
    hasOthers: changes.some(({ field }) => !(field in LABELS) && !(field in PICTURES)),
  };
}

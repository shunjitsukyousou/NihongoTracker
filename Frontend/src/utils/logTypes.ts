import type { ILog } from '../types';

/**
 * The log types offered by the create/quick log forms, in display order.
 *
 * Kept here rather than inline in each form: QuickLog and LogScreen drifted
 * apart once already and QuickLog silently lost the `book` type.
 */
export const LOG_TYPE_OPTIONS: {
  value: NonNullable<ILog['type']>;
  label: string;
}[] = [
  { value: 'anime', label: 'Anime' },
  { value: 'manga', label: 'Manga' },
  { value: 'vn', label: 'Visual Novel' },
  { value: 'game', label: 'Video Game' },
  { value: 'video', label: 'Video' },
  { value: 'tv show', label: 'TV Show' },
  { value: 'movie', label: 'Movie' },
  { value: 'light-novel', label: 'Light Novel' },
  { value: 'reading', label: 'Reading' },
  { value: 'book', label: 'Book' },
  { value: 'audio', label: 'Audio' },
];

const LABEL_BY_TYPE = new Map<string, string>([
  ...LOG_TYPE_OPTIONS.map(({ value, label }) => [value, label] as const),
  ['other', 'Other'],
]);

/** Label of a log type, for lists that build their own options. */
export function getLogTypeLabel(type: string): string | undefined {
  return LABEL_BY_TYPE.get(type as NonNullable<ILog['type']>);
}

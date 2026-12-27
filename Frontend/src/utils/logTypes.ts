import { MEDIA_TYPE_LABELS } from '../constants/labels';
import type { ILog } from '../types';

type LogType = ILog['type'];

/** Options with a value and a label, for the lists that offer types. */
export function typeOptions<T extends LogType>(
  types: readonly T[]
): { value: T; label: string }[] {
  return types.map((value) => ({ value, label: MEDIA_TYPE_LABELS[value] }));
}

/** The log types offered by the create and quick log forms, in display order. */
export const LOG_TYPE_OPTIONS = typeOptions([
  'anime',
  'manga',
  'vn',
  'game',
  'video',
  'tv show',
  'movie',
  'light-novel',
  'reading',
  'book',
  'audio',
  'anki',
]);

/** The types of titles that the media sources and the lists know, in display order. */
export const MEDIA_TYPE_OPTIONS = typeOptions([
  'anime',
  'manga',
  'light-novel',
  'vn',
  'game',
  'video',
  'movie',
  'tv show',
  'book',
]);

/** The types that no source has titles for, so a search finds nothing. */
export const UNTITLED_TYPES: readonly string[] = ['reading', 'audio', 'anki', 'other'];

/** The types with a reading speed. */
export const READING_TYPES = [
  'reading',
  'light-novel',
  'vn',
  'game',
  'manga',
  'book',
] as const satisfies readonly LogType[];

/** The types whose titles have episodes. */
export const EPISODE_TYPES: readonly string[] = ['anime', 'tv show'];

/** Label of a log type, for lists that build their own options. */
/** The chosen types in words. Empty when the user chose all of them. */
export function chosenTypesText(types: string[], all: readonly string[]): string {
  if (types.length === all.length) return '';
  if (types.length > 3 || !types.length) return `${types.length} types`;
  return types.map((type) => getLogTypeLabel(type) ?? type).join(', ');
}

export function getLogTypeLabel(type: string): string | undefined {
  return (MEDIA_TYPE_LABELS as Record<string, string>)[type];
}

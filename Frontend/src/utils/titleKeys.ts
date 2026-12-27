import type { IMediaDocument } from '../types';
import { mediaSelectionKey } from './immersionList';

/** The titles of an address, such as `vn:v11,anime:7`. */
export const readTitleKeys = (value: string | null): string[] => [
  ...new Set((value ?? '').split(',').filter((key) => /^[^:]+:.+$/.test(key))),
];

/** The page of a title from its key. */
export function titleKeyPath(key: string): string {
  const at = key.indexOf(':');
  return `/${encodeURIComponent(key.slice(0, at))}/${encodeURIComponent(key.slice(at + 1))}`;
}

type TitleRef = Pick<IMediaDocument, 'type' | 'contentId'>;

/** The statistics page with only some titles, over all time. */
export function titleStatsPath(username: string, titles: TitleRef[]): string {
  const params = new URLSearchParams({ period: 'total', titles: titles.map(mediaSelectionKey).join(',') });
  return `/user/${encodeURIComponent(username)}/stats?${params}`;
}

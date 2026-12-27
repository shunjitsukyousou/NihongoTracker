import type { IMediaDocument } from '../types';
import { mediaSelectionKey } from './immersionList';

/** The titles of an address, such as `vn:v11,anime:7`. */
export const readTitleKeys = (value: string | null): string[] => [
  ...new Set((value ?? '').split(',').filter((key) => /^[^:]+:.+$/.test(key))),
];

export function splitTitleKey(key: string): { type: string; contentId: string } {
  const at = key.indexOf(':');
  return { type: key.slice(0, at), contentId: key.slice(at + 1) };
}

/** The page of a title from its key. */
export function titleKeyPath(key: string): string {
  const { type, contentId } = splitTitleKey(key);
  return `/${encodeURIComponent(type)}/${encodeURIComponent(contentId)}`;
}

type TitleRef = Pick<IMediaDocument, 'type' | 'contentId'>;

/** The page that puts titles beside each other. */
export const comparePath = (titles: TitleRef[]) =>
  `/compare?${new URLSearchParams({ titles: titles.map(mediaSelectionKey).join(',') })}`;

/** The statistics page with only some titles, over all time. */
export function titleStatsPath(username: string, titles: TitleRef[]): string {
  const params = new URLSearchParams({ period: 'total', titles: titles.map(mediaSelectionKey).join(',') });
  return `/user/${encodeURIComponent(username)}/stats?${params}`;
}

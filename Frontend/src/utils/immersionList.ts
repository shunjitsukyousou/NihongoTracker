import type { IMediaDocument } from '../types';

export type MediaStatus = NonNullable<IMediaDocument['mediaStatus']>;
export type StatusFilter = MediaStatus | 'unset';

export const MEDIA_STATUSES: MediaStatus[] = [
  'completed',
  'in_progress',
  'planning',
  'paused',
  'dropped',
];
export const STATUS_FILTERS: StatusFilter[] = [...MEDIA_STATUSES, 'unset'];

export function mediaSelectionKey(
  media: Pick<IMediaDocument, 'type' | 'contentId'>,
) {
  return `${media.type}:${media.contentId}`;
}

export function getMediaStatus(
  media: Pick<IMediaDocument, 'mediaStatus' | 'isCompleted'>,
): StatusFilter {
  return media.mediaStatus ?? (media.isCompleted ? 'completed' : 'unset');
}

export function parseStatusFilters(value: string | null): StatusFilter[] {
  if (value === null || value === 'all') return [...STATUS_FILTERS];
  const filters = [
    ...new Set(
      value
        .split(',')
        .filter((status): status is StatusFilter =>
          STATUS_FILTERS.includes(status as StatusFilter),
        ),
    ),
  ];
  return value && filters.length === 0 ? [...STATUS_FILTERS] : filters;
}

export async function runMediaBatch<T extends Pick<IMediaDocument, 'type' | 'contentId'>>(
  items: T[],
  action: (media: T) => Promise<unknown>,
) {
  const succeeded: string[] = [];
  const failed: string[] = [];
  let firstError: unknown;
  // List entries share one document. Send writes in order to preserve earlier additions.
  for (const media of items) {
    try {
      await action(media);
      succeeded.push(mediaSelectionKey(media));
    } catch (error) {
      failed.push(mediaSelectionKey(media));
      firstError ??= error;
    }
  }
  return { succeeded, failed, firstError };
}

export type RandomPickScope = 'planning' | 'backlog';

/**
 * Statuses of each random pick scope. The backlog is every unfinished title that is not dropped.
 * It includes logged titles without a status, because most titles in the list never get one.
 */
const RANDOM_PICK_STATUSES: Record<RandomPickScope, StatusFilter[]> = {
  planning: ['planning'],
  backlog: ['planning', 'in_progress', 'paused', 'unset'],
};

/**
 * A random title of the scope. `previous` is skipped when another title is
 * available, so "Pick another" always changes the title.
 */
export function pickRandomMedia<T extends Pick<IMediaDocument, 'type' | 'contentId' | 'mediaStatus' | 'isCompleted'>>(
  media: T[],
  scope: RandomPickScope,
  previous: string | null = null,
  random: () => number = Math.random,
): T | null {
  // YouTube channels have no status, and they are not titles to start.
  const pool = media.filter(
    (item) => item.type !== 'video' && RANDOM_PICK_STATUSES[scope].includes(getMediaStatus(item)),
  );
  const fresh = pool.length > 1 ? pool.filter((item) => mediaSelectionKey(item) !== previous) : pool;
  if (fresh.length === 0) return null;
  return fresh[Math.min(fresh.length - 1, Math.floor(random() * fresh.length))];
}

export const COLD_WEEKS = 4;

/** The titles in progress where nothing happened for some weeks, the longest pause first. */
export function coldTitles<T extends Pick<IMediaDocument, 'quietSince'>>(media: T[], now: number): T[] {
  const limit = now - COLD_WEEKS * 7 * 86_400_000;
  const since = (item: T) => Date.parse(item.quietSince ?? '');
  return media.filter((item) => since(item) <= limit).sort((a, b) => since(a) - since(b));
}

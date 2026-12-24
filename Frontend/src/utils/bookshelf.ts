import type { IMediaDocument } from '../types';
import { DEFAULT_EPISODE_MINUTES, WATCH_TYPES, positive } from './immersionListStats';

/** A usual reading speed. It only puts read and watched titles on one scale. */
const CHARS_PER_HOUR = 15_000;
const THINNEST = 30;
const THICKEST = 96;

export type ShelfLength = Pick<
  IMediaDocument,
  'type' | 'characters' | 'totalChars' | 'totalTime' | 'episodes' | 'totalEpisodes' | 'episodeDuration' | 'runtime'
>;

/** The hours that a title takes: from its length, or from the logs when no source has the length. */
export function titleHours(media: ShelfLength): number {
  const logged = positive(media.totalTime) / 60;
  if (WATCH_TYPES.includes(media.type)) {
    const episodes = positive(media.episodes) || positive(media.totalEpisodes);
    const minutes =
      media.type === 'movie'
        ? positive(media.runtime)
        : episodes * (positive(media.episodeDuration) || DEFAULT_EPISODE_MINUTES);
    return minutes / 60 || logged;
  }
  const chars = positive(media.characters) || positive(media.totalChars);
  return chars / CHARS_PER_HOUR || logged;
}

/** The width of a spine in pixels. The root keeps a very long title from filling the shelf. */
export function spineWidth(media: ShelfLength): number {
  return Math.round(Math.min(THICKEST, THINNEST + Math.sqrt(titleHours(media)) * 6));
}

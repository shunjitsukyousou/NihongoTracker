import { EPISODE_TYPES } from './logTypes';

const MINUTES_PER_EPISODE = 24;

/**
 * Minutes that a log adds to the totals. Anime and TV shows often have episodes and no time,
 * so each episode counts 24 minutes then.
 *
 * This is the browser copy of `minutes` in `Server/src/stats.rs`. Change the rule in both
 * places, or the profile disagrees with the stats screen.
 */
export function effectiveLogMinutes(log: {
  type?: string;
  time?: number | null;
  episodes?: number | null;
}): number {
  const time = Math.max(0, Number(log.time) || 0);
  if (time > 0 || !EPISODE_TYPES.includes(log.type ?? '')) return time;
  return Math.max(0, log.episodes ?? 0) * MINUTES_PER_EPISODE;
}

/**
 * Minutes a log actually contributes to immersion totals.
 *
 * Anime is routinely logged as "3 episodes" with no duration, so summing `time`
 * alone silently drops those logs. The server counts 24 minutes for each episode instead.
 *
 * This is the browser copy of `minutes` in `Server/src/stats.rs`. Change the rule in both
 * places, or the profile disagrees with the stats screen.
 */
const MINUTES_PER_ANIME_EPISODE = 24;

export function effectiveLogMinutes(log: {
  type?: string;
  time?: number | null;
  episodes?: number | null;
}): number {
  if (log.type === 'anime' && !log.time && (log.episodes ?? 0) > 0) {
    return (log.episodes as number) * MINUTES_PER_ANIME_EPISODE;
  }
  return Math.max(0, Number(log.time) || 0);
}

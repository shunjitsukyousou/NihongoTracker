import type { QueryClient } from '@tanstack/react-query';
import type { ILog } from '../types.js';
import { invalidateSocialQueries } from './socialQueries';

const LOG_SCREEN_QUERY_KEYS: Partial<Record<ILog['type'], string[]>> = {
  'light-novel': ['readingLogs'],
  anime: ['animeLogs'],
  manga: ['mangaLogs'],
  reading: ['readingLogs'],
  vn: ['vnLogs'],
  game: ['gameLogs'],
  video: ['videoLogs', 'movieLogs', 'tvShowLogs'],
  movie: ['movieLogs'],
  'tv show': ['tvShowLogs'],
  book: ['bookLogs'],
};

/**
 * Refresh the goals, the profile stats, Wrapped, and the Home totals after a log changes.
 * The goal keys start with the username, so the key ['dailyGoals'] does not match them.
 */
export function invalidateProgressQueries(queryClient: QueryClient) {
  void queryClient.invalidateQueries({ predicate: (query) =>
    ['dailyGoals', 'longTermGoals'].some((key) =>
      query.queryKey[0] === key || query.queryKey[1] === key
    ),
  });
  void queryClient.invalidateQueries({ queryKey: ['user'] });
  void queryClient.invalidateQueries({ queryKey: ['levels'] });
  void queryClient.invalidateQueries({ queryKey: ['study'] });
  void queryClient.invalidateQueries({ queryKey: ['wrapped'] });
  void queryClient.invalidateQueries({ queryKey: ['achievements'] });
  void queryClient.invalidateQueries({ queryKey: ['series'] });
  // The newest log of a title suggests the language of the next one.
  void queryClient.invalidateQueries({ queryKey: ['titleLanguage'] });
  void queryClient.invalidateQueries({ predicate: (query) =>
    ['logsHero', 'recentLogs'].includes(String(query.queryKey[0])),
  });
}

/** Refresh all lists and totals after an edit or a delete of saved logs. */
export function invalidateChangedLogs(queryClient: QueryClient) {
  void queryClient.invalidateQueries({
    predicate: ({ queryKey }) => queryKey.some((key) => key === 'logs' || key === 'user'),
  });
  invalidateProgressQueries(queryClient);
  void invalidateSocialQueries(queryClient);
}

/** Refresh everything about both titles after logs moved to a title of this type. */
export function invalidateMovedLogs(queryClient: QueryClient, type: ILog['type']) {
  invalidateChangedLogs(queryClient);
  invalidateLogScreenQueries(queryClient, type);
  for (const key of ['mediaStats', 'vnRoutes']) void queryClient.invalidateQueries({ queryKey: [key] });
}

export const invalidateLogScreenQueries = (
  queryClient: QueryClient,
  type: ILog['type'] | null | undefined,
  username?: string
) => {
  // A new log creates a social activity entry. Refresh every dashboard feed
  // scope so the entry appears without a manual reload.
  void queryClient.invalidateQueries({ queryKey: ['socialActivities'] });
  invalidateProgressQueries(queryClient);

  if (!type) return;
  queryClient.invalidateQueries({ queryKey: ['immersionForecasts'] });
  const keys = LOG_SCREEN_QUERY_KEYS[type];
  if (!keys || keys.length === 0) return;

  keys.forEach((key) => {
    queryClient.invalidateQueries({
      predicate: (query) => {
        if (query.queryKey[0] !== key) return false;
        if (!username) return true;
        return query.queryKey[1] === username;
      },
    });
  });

  // Invalidate immersion list so completion status from backend auto-complete is reflected
  queryClient.invalidateQueries({
    predicate: (query) =>
      Array.isArray(query.queryKey) && query.queryKey[0] === 'ImmersionList',
  });

  // Invalidate media queries so the media details page picks up new isCompleted status
  queryClient.invalidateQueries({
    predicate: (query) =>
      Array.isArray(query.queryKey) && query.queryKey[0] === 'media',
  });
};

import type { QueryClient } from '@tanstack/react-query';
import type { StemExerciseFilter, StemLogFilter, StemStatsFilter } from '../api/stemApi';

/**
 * The query keys of all STEM data. `offline/queryPersistence.ts` does not save a query whose key
 * has the word "search" or "suggest", so do not use these words in a key. A filter with `search`
 * is not saved for this reason.
 */
export const stemKeys = {
  all: ['stem'],
  topics: ['stem', 'topics'],
  topic: (id: string) => ['stem', 'topic', id],
  resources: ['stem', 'resources'],
  resource: (id: string) => ['stem', 'resource', id],
  logs: (filter: StemLogFilter = {}) => ['stem', 'logs', filter],
  /** The same logs in pages, for a list that loads more. */
  logPages: (filter: StemLogFilter = {}) => ['stem', 'logPages', filter],
  /** The logs that wait on the phone. */
  waiting: ['stem', 'waiting'],
  log: (id: string) => ['stem', 'log', id],
  exercises: (filter: StemExerciseFilter = {}) => ['stem', 'exercises', filter],
  reviews: ['stem', 'reviews'],
  settings: ['stem', 'settings'],
  stats: (filter: StemStatsFilter) => ['stem', 'stats', filter],
  exercise: (id: string) => ['stem', 'exercise', id],
} as const;

/**
 * Call this after each STEM change. The numbers of topics, sections, and resources come from the
 * logs, so a narrower rule misses some of them. The levels, the main level of the user, and the days
 * of both sides count STEM too.
 */
export function invalidateStem(queryClient: QueryClient) {
  return Promise.all([stemKeys.all, ['levels'], ['study'], ['user']].map((queryKey) => queryClient.invalidateQueries({ queryKey })));
}

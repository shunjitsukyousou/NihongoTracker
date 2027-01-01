import type { QueryClient } from '@tanstack/react-query';
import type { PracticeFilter, StemExerciseFilter, StemLogFilter, StemStatsFilter } from '../api/stemApi';

/** The query keys of all STEM data. */
export const stemKeys = {
  all: ['stem'],
  topics: ['stem', 'topics'],
  notes: ['stem', 'notes'],
  topic: (id: string) => ['stem', 'topic', id],
  skills: ['stem', 'skills'],
  nextSkills: ['stem', 'nextSkills'],
  resources: ['stem', 'resources'],
  resource: (id: string) => ['stem', 'resource', id],
  matches: (id: string) => ['stem', 'matches', id],
  logs: (filter: StemLogFilter = {}) => ['stem', 'logs', filter],
  /** The same logs in pages, for a list that loads more. */
  logPages: (filter: StemLogFilter = {}) => ['stem', 'logPages', filter],
  practice: (filter: PracticeFilter) => ['stem', 'practice', filter],
  deletedLogs: ['stem', 'deletedLogs'],
  log: (id: string) => ['stem', 'log', id],
  exercises: (filter: StemExerciseFilter = {}) => ['stem', 'exercises', filter],
  cards: (topic?: string) => ['stem', 'cards', topic ?? 'all'],
  reviews: ['stem', 'reviews'],
  settings: ['stem', 'settings'],
  goals: ['stem', 'goals'],
  stats: (filter: StemStatsFilter) => ['stem', 'stats', filter],
  hours: (filter: StemStatsFilter) => ['stem', 'hours', filter],
  insights: ['stem', 'insights'],
  wrapped: (year?: number, month?: number) => ['stem', 'wrapped', year ?? 'current', month ?? 'year'],
  exercise: (id: string) => ['stem', 'exercise', id],
} as const;

/** The second part of the keys of the language goals. The first part is the name of the user. */
const LANGUAGE_GOALS: unknown[] = ['dailyGoals', 'longTermGoals'];

/**
 * Call this after each STEM change. The numbers of topics, sections, and resources come from the
 * logs, so a narrower rule misses some of them. The levels, the main level of the user, and the days
 * of both sides count STEM too. STEM in a language counts for the goals and the streaks of the languages.
 */
export function invalidateStem(queryClient: QueryClient) {
  const goals = ({ queryKey }: { queryKey: readonly unknown[] }) => LANGUAGE_GOALS.includes(queryKey[1]);
  return Promise.all([
    ...[stemKeys.all, ['levels'], ['study'], ['user'], ['achievements'], ['user-stats']].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
    queryClient.invalidateQueries({ predicate: goals }),
  ]);
}

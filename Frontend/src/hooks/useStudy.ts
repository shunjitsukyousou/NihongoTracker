import { useMemo } from 'react';
import { queryOptions, useQuery } from '@tanstack/react-query';
import { getChallengesFn, getDayStudyFn, getStudyFn, getStudyGoalsFn, getTimetableFn } from '../api/studyApi';
import { useStudyScope, type StudyScope } from '../store/studyScope';
import { useStatsLanguage } from '../store/statsLanguage';
import { languageName } from '../utils/immersionLanguages';
import { studyOfLanguage, withShared } from '../utils/studyLanguage';

export const CHALLENGES_KEY = ['study', 'challenges'];

export function useStudy(enabled = true) {
  return useQuery({ queryKey: ['study'], queryFn: getStudyFn, enabled });
}

/** All that the owner logged on a day. */
export const dayStudyQuery = (day: string) =>
  queryOptions({
    queryKey: ['study', 'day', day],
    queryFn: () => getDayStudyFn(day),
    // Logs can arrive from the other computers through the sync, so read again after a minute.
    staleTime: 60_000,
  });

export function useStudyGoals(enabled = true) {
  return useQuery({
    // A change of ['study'] also loads the goals again.
    queryKey: ['study', 'goals'],
    queryFn: getStudyGoalsFn,
    // The progress starts again with a new day.
    refetchInterval: 10 * 60 * 1000,
    enabled,
  });
}

/** The small goals of this week. */
export function useChallenges() {
  return useQuery({ queryKey: CHALLENGES_KEY, queryFn: getChallengesFn, refetchInterval: 10 * 60 * 1000 });
}

/** The planned days of a week, from its first day. */
export function useTimetable(from: string) {
  return useQuery({
    queryKey: ['study', 'timetable', from],
    queryFn: () => getTimetableFn(from),
    refetchInterval: 10 * 60 * 1000,
  });
}

/**
 * The study with the language of the statistics switcher. STEM keeps its numbers. With only the languages,
 * the time of STEM in a language counts for them.
 */
export function useLanguageStudy(shownScope?: StudyScope) {
  const chosenScope = useStudyScope();
  const scope = shownScope ?? chosenScope;
  const query = useStudy();
  const language = useStatsLanguage();
  const data = useMemo(
    () => query.data && studyOfLanguage(scope === 'languages' ? withShared(query.data) : query.data, language),
    [query.data, language, scope],
  );
  /** The name of the chosen language. Undefined means all languages. */
  const chosenName = language && languageName(language);
  return { ...query, data, chosenName };
}

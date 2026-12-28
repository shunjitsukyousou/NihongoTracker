import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getChallengesFn, getStudyFn, getStudyGoalsFn, getTimetableFn } from '../api/studyApi';
import { useStatsLanguage } from '../store/statsLanguage';
import { languageName } from '../utils/immersionLanguages';
import { studyOfLanguage } from '../utils/studyLanguage';

export const CHALLENGES_KEY = ['study', 'challenges'];

export function useStudy(enabled = true) {
  return useQuery({ queryKey: ['study'], queryFn: getStudyFn, enabled });
}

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

/** The study with the language of the statistics switcher. STEM keeps its numbers. */
export function useLanguageStudy() {
  const query = useStudy();
  const language = useStatsLanguage();
  const data = useMemo(() => query.data && studyOfLanguage(query.data, language), [query.data, language]);
  /** The name of the chosen language. Undefined means all languages. */
  const chosenName = language && languageName(language);
  return { ...query, data, chosenName };
}

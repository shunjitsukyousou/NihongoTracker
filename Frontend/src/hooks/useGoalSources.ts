import { useQuery } from '@tanstack/react-query';
import { getDailyGoalsFn, getLongTermGoalsFn } from '../api/trackerApi';
import { useStemGoals, useStemTopics } from '../stem/queries';
import type { StudyScope } from '../store/studyScope';
import { useUserDataStore } from '../store/userData';
import type { HomeGoalSources } from '../utils/homeGoals';
import { useStudyGoals } from './useStudy';

/** The progress starts again with a new day. */
const REFRESH = 10 * 60_000;

/** The goals of a kind of study. The combined ones are there only with both. Without `language`, all languages count. */
export function useGoalSources(scope: StudyScope, language?: string): { sources: HomeGoalSources; isLoading: boolean } {
  const username = useUserDataStore((state) => state.user?.username);
  const [hasLanguages, hasStem] = [scope !== 'stem', scope !== 'languages'];
  const study = useStudyGoals(scope === 'both');
  const immersion = useQuery({
    queryKey: [username, 'dailyGoals'],
    queryFn: () => getDailyGoalsFn(username),
    refetchInterval: REFRESH,
    enabled: hasLanguages,
  });
  const longTerm = useQuery({
    queryKey: [username, 'longTermGoals'],
    queryFn: () => getLongTermGoalsFn(username),
    refetchInterval: REFRESH,
    enabled: hasLanguages,
  });
  const stem = useStemGoals(hasStem);
  const { tree } = useStemTopics(hasStem);
  return {
    // A query that is off can still have the data of another choice.
    sources: {
      study: scope === 'both' ? study.data : undefined,
      immersion: hasLanguages ? (immersion.data ?? undefined) : undefined,
      longTerm: hasLanguages ? longTerm.data?.goals : undefined,
      stem: hasStem ? stem.data : undefined,
      language,
      topicName: (id) => tree.get(id)?.name,
    },
    isLoading: [study, immersion, longTerm, stem].some((query) => query.isLoading),
  };
}

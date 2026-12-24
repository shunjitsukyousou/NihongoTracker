import { useQuery } from '@tanstack/react-query';
import { getDailyGoalsFn, getLongTermGoalsFn } from '../../api/trackerApi';
import { useStudyGoals } from '../../hooks/useStudy';
import { useStemGoals, useStemTopics } from '../../stem/queries';
import { useStatsLanguage } from '../../store/statsLanguage';
import { useStudyScope } from '../../store/studyScope';
import { useUserDataStore } from '../../store/userData';
import { homeGoals } from '../../utils/homeGoals';

/** The progress starts again with a new day. */
const REFRESH = 10 * 60_000;

/** The goals of the chosen kind of study. The combined ones show only with Both. */
export function useHomeGoals() {
  const username = useUserDataStore((state) => state.user?.username);
  const scope = useStudyScope();
  const language = useStatsLanguage();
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
    ...homeGoals({
      study: scope === 'both' ? study.data : undefined,
      immersion: hasLanguages ? (immersion.data ?? undefined) : undefined,
      longTerm: hasLanguages ? longTerm.data?.goals : undefined,
      stem: hasStem ? stem.data : undefined,
      language,
      topicName: (id) => tree.get(id)?.name,
    }),
    isLoading: [study, immersion, longTerm, stem].some((query) => query.isLoading),
  };
}

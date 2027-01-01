import { useGoalSources } from '../../hooks/useGoalSources';
import { useStatsLanguage } from '../../store/statsLanguage';
import { useStudyScope } from '../../store/studyScope';
import { homeGoals } from '../../utils/homeGoals';

/** The goals of the chosen kind of study. */
export function useHomeGoals() {
  const { sources, isLoading } = useGoalSources(useStudyScope(), useStatsLanguage());
  return { ...homeGoals(sources), isLoading };
}

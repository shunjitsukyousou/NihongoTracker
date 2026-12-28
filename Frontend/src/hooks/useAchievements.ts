import { useQuery } from '@tanstack/react-query';
import { getAchievementsFn } from '../api/trackerApi';

/** All achievements, also the locked ones. Refresh them with `invalidateProgressQueries`. */
export const useAchievements = () => useQuery({ queryKey: ['achievements'], queryFn: getAchievementsFn });

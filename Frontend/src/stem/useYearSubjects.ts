import { useThemeColors } from '../hooks/useThemeColors';
import { useStemTopics } from './queries';
import type { StemWrapped } from './types';

/** The subjects with their time in a year or a month, the longest first. */
export function useYearSubjects(stats: StemWrapped) {
  const { tree } = useStemTopics();
  const { primary } = useThemeColors(1);
  return tree
    .below(null)
    .map(({ _id: key, name: label }) => ({
      key,
      label,
      color: tree.color(key) ?? primary,
      minutes: stats.monthly.reduce((sum, month) => sum + (month.subjects[key] ?? 0), 0),
    }))
    .sort((a, b) => b.minutes - a.minutes);
}

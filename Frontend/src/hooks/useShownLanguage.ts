import { useStatsLanguage } from '../store/statsLanguage';
import { languageName } from '../utils/immersionLanguages';
import { useImmersionLanguages } from './useLogLanguage';

/** The language of the statistics switcher as a picture of a chart names it. */
export function useShownLanguage(): string {
  const chosen = useStatsLanguage();
  const learned = useImmersionLanguages();
  if (chosen) return languageName(chosen);
  return learned.length === 1 ? languageName(learned[0]) : 'All languages';
}

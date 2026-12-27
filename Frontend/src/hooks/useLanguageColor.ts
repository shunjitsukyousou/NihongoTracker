import { useUserDataStore } from '../store/userData';
import { languageColor } from '../utils/languageColors';
import { useImmersionLanguages } from './useLogLanguage';

/** Gives the color of a language: the one that the user chose, or else a color of its own. */
export function useLanguageColor(): (code: string) => string {
  const languages = useImmersionLanguages();
  const chosen = useUserDataStore((state) => state.user?.settings?.languageColors);
  return (code) => languageColor(code, languages, chosen);
}

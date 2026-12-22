import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { useImmersionLanguages } from '../hooks/useLogLanguage';

export const ALL_LANGUAGES = 'all';

/** The language of the statistics screens. `all` counts every language. */
export const useStatsLanguageStore = create<{ language: string; setLanguage: (language: string) => void }>()(
  persist((set) => ({ language: ALL_LANGUAGES, setLanguage: (language) => set({ language }) }), {
    name: 'statsLanguage',
  })
);

/**
 * The language for statistics requests, or undefined for all languages. A language that the
 * user removed from the settings falls back to all languages.
 */
export function useStatsLanguage(): string | undefined {
  const language = useStatsLanguageStore((state) => state.language);
  return chosenLanguage(language, useImmersionLanguages());
}

/** The same language outside a component. */
export const statsLanguageOf = (languages: string[]) => chosenLanguage(useStatsLanguageStore.getState().language, languages);

function chosenLanguage(language: string, languages: string[]): string | undefined {
  return languages.length > 1 && languages.includes(language) ? language : undefined;
}

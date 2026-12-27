import { useStudy } from '../hooks/useStudy';
import { languageName } from '../utils/immersionLanguages';
import LanguageDot from './LanguageDot';
import { StreakCard } from './stats/StatsParts';

/** The streak of all languages and of each language. The switcher and the filters do not change them. */
export default function LanguageStreaks() {
  const { data } = useStudy();
  if (!data?.streaks.languages.longest) return null;
  const { languages, byLanguage } = data.streaks;
  return (
    <StreakCard
      all={languages}
      parts={Object.entries(byLanguage).map(([id, streak]) => ({ id, name: languageName(id), dot: <LanguageDot code={id} />, streak }))}
    />
  );
}

import { useStudy } from '../hooks/useStudy';
import { languageName } from '../utils/immersionLanguages';
import StreakList from './StreakList';

/** The streak of all languages and of each language. The switcher and the filters do not change them. */
export default function LanguageStreaks() {
  const { data } = useStudy();
  if (!data?.streaks.languages.longest) return null;
  const { languages, byLanguage } = data.streaks;
  const each = Object.entries(byLanguage).map(([id, streak]) => ({ id, name: languageName(id), streak }));
  return (
    <section className="surface min-w-0 space-y-3 p-4 sm:p-5" aria-label="Streaks">
      <h2 className="font-semibold">Streaks</h2>
      <StreakList rows={each.length > 1 ? [{ id: 'all', name: 'All languages', streak: languages }, ...each] : each} />
    </section>
  );
}

import { useStudy } from '../hooks/useStudy';
import { languageName } from '../utils/immersionLanguages';
import { plural } from '../utils/plural';

/** The streak of all languages and of each language. The switcher and the filters do not change them. */
export default function LanguageStreaks() {
  const { data } = useStudy();
  if (!data?.streaks.languages.longest) return null;
  const { languages, byLanguage } = data.streaks;
  const each = Object.entries(byLanguage);
  return (
    <section className="surface min-w-0 space-y-4 p-4 sm:p-5" aria-label="Streaks">
      <h2 className="font-semibold">Streaks</h2>
      <div>
        <p>
          <span className="text-4xl font-bold">{languages.current}</span>{' '}
          <span className="text-base-content/70">{plural(languages.current, 'day', 'days')} in a row</span>
        </p>
        <p className="text-sm text-base-content/70">
          Longest: {languages.longest} {plural(languages.longest, 'day', 'days')}
        </p>
      </div>
      {each.length > 1 && (
        <ul className="divide-y divide-base-300 border-t border-base-300 text-sm">
          {each.map(([id, { current, longest }]) => (
            <li key={id} className="flex flex-wrap justify-between gap-x-3 py-2.5">
              <span className="font-medium">{languageName(id)}</span>
              <span className="text-base-content/70 tabular-nums">
                {current} {plural(current, 'day', 'days')}, longest {longest}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

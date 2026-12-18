import { useTranslation } from 'react-i18next';
import { useImmersionLanguages } from '../hooks/useLogLanguage';
import { ALL_LANGUAGES, useStatsLanguage, useStatsLanguageStore } from '../store/statsLanguage';
import { languageName } from '../utils/immersionLanguages';

/** Chooses the language of the statistics. It is hidden while the user learns one language. */
export default function StatsLanguageSwitcher({ className = '' }: { className?: string }) {
  const { t, i18n } = useTranslation('common');
  const languages = useImmersionLanguages();
  const current = useStatsLanguage() ?? ALL_LANGUAGES;
  const setLanguage = useStatsLanguageStore((state) => state.setLanguage);
  if (languages.length < 2) return null;
  const choices = [ALL_LANGUAGES, ...languages];
  return (
    <div className={`join ${className}`} role="group" aria-label={t('immersionLanguage.statsLabel')}>
      {choices.map((code) => (
        <button
          key={code}
          type="button"
          aria-pressed={current === code}
          className={current === code ? 'join-item btn btn-primary btn-sm' : 'join-item btn btn-outline btn-sm'}
          onClick={() => setLanguage(code)}
        >
          {code === ALL_LANGUAGES ? t('immersionLanguage.all') : languageName(code, i18n.language)}
        </button>
      ))}
    </div>
  );
}

import { Heart, Target } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import PageContainer from '../components/ui/PageContainer';
import LevelRecommendations from '../components/LevelRecommendations';
import TasteRecommendations from '../components/TasteRecommendations';
import StatsLanguageSwitcher from '../components/StatsLanguageSwitcher';

export default function RecommendationsScreen() {
  const { t } = useTranslation('media');
  const [searchParams, setSearchParams] = useSearchParams();
  const showTaste = searchParams.get('tab') === 'taste';

  const setTab = (tab: 'level' | 'taste') => {
    setSearchParams({ tab });
  };

  return (
    <PageContainer className="max-w-5xl">
      <div className="mb-6">
        <h1 className="text-3xl font-bold">{t('recommendations.pageTitle')}</h1>
        <p className="mt-1 text-base-content/70">
          {t('recommendations.pageSubtitle')}
        </p>
        <StatsLanguageSwitcher className="mt-3" />
      </div>

      <div className="join mb-6" role="tablist">
        <button
          role="tab"
          className={`join-item btn gap-2 ${showTaste ? 'btn-outline' : 'btn-primary'}`}
          aria-selected={!showTaste}
          onClick={() => setTab('level')}
        >
          <Target className="h-4 w-4" />
          {t('levelRecommendations.tab')}
        </button>
        <button
          role="tab"
          className={`join-item btn gap-2 ${showTaste ? 'btn-primary' : 'btn-outline'}`}
          aria-selected={showTaste}
          onClick={() => setTab('taste')}
        >
          <Heart className="h-4 w-4" />
          {t('tasteRecommendations.tab')}
        </button>
      </div>

      {showTaste ? (
        <TasteRecommendations limit={24} />
      ) : (
        <LevelRecommendations limit={24} />
      )}
    </PageContainer>
  );
}

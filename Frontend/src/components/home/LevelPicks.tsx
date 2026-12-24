import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { getLevelRecommendationsFn } from '../../api/mediaSocialApi';
import { MEDIA_TYPE_LABELS } from '../../constants/labels';
import { useStatsLanguage } from '../../store/statsLanguage';
import { getMediaDisplayTitle, titleLang } from '../../utils/mediaTitle';
import HomeSection from './HomeSection';
import MediaCover from './MediaCover';

const LIMIT = 3;

/** A few titles for the level of the user. It is hidden without any, as in a language without ratings. */
export default function LevelPicks() {
  const language = useStatsLanguage();
  const { data } = useQuery({
    queryKey: ['levelRecommendations', 'home', language],
    queryFn: () => getLevelRecommendationsFn({ category: 'reading', limit: LIMIT, language }),
    staleTime: 10 * 60_000,
  });
  if (!data?.items.length) return null;
  return (
    <HomeSection
      title="For your level"
      action={
        <Link to="/recommendations?tab=level" className="link-hover text-sm text-base-content/70">
          See more
        </Link>
      }
    >
      <ul className="surface overflow-hidden py-1">
        {data.items.map((item) => (
          <li key={`${item.type}:${item.contentId}`}>
            <Link
              to={`/${encodeURIComponent(item.type)}/${encodeURIComponent(item.contentId)}`}
              className="flex items-center gap-3 px-4 py-2 transition-colors hover:bg-base-200/60"
            >
              <MediaCover type={item.type} media={item} className="h-14 w-10" />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium" lang={titleLang(item)}>
                  {getMediaDisplayTitle(item)}
                </span>
                <span className="text-sm text-base-content/70">{MEDIA_TYPE_LABELS[item.type]}</span>
              </span>
              <span className="shrink-0 text-sm text-base-content/70 tabular-nums">Jiten {item.jitenDifficulty.toFixed(1)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </HomeSection>
  );
}

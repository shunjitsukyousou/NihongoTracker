import { useOutletContext } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  BarChart3,
  CheckCircle2,
  Clock3,
  MessageSquareText,
  PlayCircle,
  Percent,
  Star,
  Timer,
  Users,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { getMediaCommunityFn } from '../api/mediaSocialApi';
import { OutletMediaContextType } from '../types';
import { numberWithCommas } from '../utils/utils';
import ActivityCard from '../components/social/ActivityCard';

export default function MediaSocial() {
  const { t } = useTranslation(['media', 'common']);
  const { mediaDocument, mediaType } = useOutletContext<OutletMediaContextType>();
  const mediaId = mediaDocument?.contentId;
  const type = mediaDocument?.type ?? mediaType;
  const title =
    mediaDocument?.title.contentTitleEnglish ||
    mediaDocument?.title.contentTitleRomaji ||
    mediaDocument?.title.contentTitleNative ||
    '';
  const communityQuery = useQuery({
    queryKey: ['mediaCommunity', type, mediaId],
    queryFn: () => getMediaCommunityFn(type!, mediaId!),
    enabled: Boolean(type && mediaId),
    staleTime: 60_000,
  });
  const community = communityQuery.data;
  return (
    <main className="container mx-auto max-w-7xl px-4 py-8">
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold">
            {t('media:social.title', { title })}
          </h1>
          <p className="text-sm text-base-content/70">{t('media:social.subtitle')}</p>
        </div>
      </div>

      {communityQuery.isError && (
        <div role="alert" className="alert alert-error mb-6">
          <span>{t('media:social.loadFailed')}</span>
          <button className="btn btn-sm" onClick={() => communityQuery.refetch()}>
            {t('media:social.retry')}
          </button>
        </div>
      )}

      {communityQuery.isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-busy="true">
          {Array.from({ length: 4 }).map((_, index) => (
            <div key={index} className="skeleton h-28 w-full" />
          ))}
        </div>
      ) : community ? (
        <>
          <section className="card surface mb-6">
            <div className="card-body">
              <h2 className="card-title text-lg">
                <BarChart3 className="h-5 w-5" />
                {t('media:social.communityStats')}
              </h2>
              <div className="stats stats-vertical mt-2 w-full shadow-sm sm:stats-horizontal">
                <div className="stat">
                  <Users className="stat-figure h-5 w-5 text-primary" />
                  <div className="stat-title">{t('media:social.trackingUsers')}</div>
                  <div className="stat-value text-primary">
                    {numberWithCommas(community.stats.trackingUsers)}
                  </div>
                </div>
                <div className="stat">
                  <CheckCircle2 className="stat-figure h-5 w-5" />
                  <div className="stat-title">{t('media:social.completedUsers')}</div>
                  <div className="stat-value">
                    {numberWithCommas(community.stats.completedUsers)}
                  </div>
                </div>
                <div className="stat">
                  <PlayCircle className="stat-figure h-5 w-5" />
                  <div className="stat-title">{t('media:social.inProgressUsers')}</div>
                  <div className="stat-value">
                    {numberWithCommas(community.stats.inProgressUsers)}
                  </div>
                </div>
                <div className="stat">
                  <Percent className="stat-figure h-5 w-5" />
                  <div className="stat-title">{t('media:social.completionRate')}</div>
                  <div className="stat-value">
                    {community.stats.completionRate !== null
                      ? `${community.stats.completionRate}%`
                      : t('media:social.notAvailable')}
                  </div>
                </div>
                <div className="stat">
                  <Star className="stat-figure h-5 w-5" />
                  <div className="stat-title">{t('media:social.averageRating')}</div>
                  <div className="stat-value">
                    {community.stats.averageRating ?? t('media:social.notAvailable')}
                  </div>
                  <div className="stat-desc">
                    {t('media:social.reviewCount', { count: community.stats.reviewCount })}
                  </div>
                </div>
                <div className="stat">
                  <Timer className="stat-figure h-5 w-5" />
                  <div className="stat-title">{t('media:social.averageCompletion')}</div>
                  <div className="stat-value">
                    {community.stats.completionDaysAverage ??
                      t('media:social.notAvailable')}
                  </div>
                  {community.stats.completionDaysAverage !== null && (
                    <div className="stat-desc">{t('media:social.days')}</div>
                  )}
                </div>
                <div className="stat">
                  <Clock3 className="stat-figure h-5 w-5" />
                  <div className="stat-title">{t('media:social.medianCompletion')}</div>
                  <div className="stat-value">
                    {community.stats.completionDaysMedian ?? t('media:social.notAvailable')}
                  </div>
                  {community.stats.completionDaysMedian !== null && (
                    <div className="stat-desc">{t('media:social.days')}</div>
                  )}
                </div>
              </div>
            </div>
          </section>

          <section className="card surface">
            <div className="card-body">
              <h2 className="card-title text-lg">
                <MessageSquareText className="h-5 w-5" />
                {t('media:social.communityActivity')}
              </h2>
              {community.activities.length > 0 ? (
                <div className="mt-2 space-y-3">
                  {community.activities.map((activity) => (
                    <ActivityCard key={activity._id} activity={activity} />
                  ))}
                </div>
              ) : (
                <p className="py-8 text-center text-base-content/70">
                  {t('media:social.noRecentActivity')}
                </p>
              )}
            </div>
          </section>
        </>
      ) : null}

    </main>
  );
}

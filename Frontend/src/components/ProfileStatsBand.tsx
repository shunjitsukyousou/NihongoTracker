import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useDateFormatting } from '../hooks/useDateFormatting';
import { useQuery } from '@tanstack/react-query';
import { ChevronDown, Share2 } from 'lucide-react';
import {
  getUserAchievementsFn,
  getUserLogsFn,
} from '../api/trackerApi';
import ShareStatsModal from './ShareStatsModal';
import { effectiveLogMinutes } from '../utils/immersionTime';

interface ProfileStatsBandProps {
  username: string;
}

const SECTION_COLLAPSE_KEY = 'profileStatsBand.collapsed';

function formatTotalTime(totalMinutes: number): string {
  const minutes = Math.max(0, Math.round(totalMinutes));
  const days = Math.floor(minutes / (24 * 60));
  const hours = Math.floor((minutes % (24 * 60)) / 60);
  const mins = minutes % 60;
  if (days > 0) return `${days}d ${hours}h ${mins}m`;
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${mins}m`;
}

export default function ProfileStatsBand({ username }: ProfileStatsBandProps) {
  const { t } = useTranslation('profile');
  const { formatNumber } = useDateFormatting();
  // daisyUI tooltips are hover-only. Touch devices need an explicit toggle.
  const [totalTimeTipOpen, setTotalTimeTipOpen] = useState(false);
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    // Collapsed by default: only expanded if the user explicitly opened it before.
    return window.localStorage.getItem(SECTION_COLLAPSE_KEY) !== '0';
  });
  const [shareOpen, setShareOpen] = useState(false);

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(SECTION_COLLAPSE_KEY, next ? '1' : '0');
      }
      return next;
    });
  };

  // Shares the query key (and therefore the cached response) with ImmersionHeatmap
  const { data: logs } = useQuery({
    queryKey: ['heatmap-logs', username],
    queryFn: () => getUserLogsFn(username, { limit: 0 }),
    enabled: !!username,
  });

  // Shares the query key with AchievementShowcaseWidget on the profile page
  const { data: achievements } = useQuery({
    queryKey: ['userAchievements', username],
    queryFn: () => getUserAchievementsFn(username),
    staleTime: 5 * 60 * 1000,
    enabled: !!username,
  });

  const { totalMinutes, totalXp } = useMemo(() => {
    let totalMinutes = 0;
    let totalXp = 0;

    for (const log of logs ?? []) {
      // Not `log.time`: anime logged as episodes without a duration carries no
      // `time`, and every other total in the app counts it at 24 min/episode.
      totalMinutes += effectiveLogMinutes(log);
      totalXp += Math.max(0, Number(log.xp) || 0);
    }

    return { totalMinutes, totalXp };
  }, [logs]);

  const earnedAchievements =
    achievements?.filter((a) => a.isEarned).length ?? 0;

  return (
    <div className="card w-full surface">
      <div className="card-body w-full p-4 sm:p-6 flex flex-col gap-3">
        {/* Header row: always visible, toggles the whole section */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <button
            type="button"
            onClick={toggleCollapsed}
            aria-expanded={!collapsed}
            className="flex min-h-11 items-center gap-1.5 whitespace-nowrap card-title text-base-content/80 hover:text-base-content transition-colors"
          >
            <ChevronDown
              className={`w-4 h-4 transition-transform ${
                collapsed ? '-rotate-90' : ''
              }`}
            />
            {t('stats.title')}
          </button>
          <button
            type="button"
            onClick={() => setShareOpen(true)}
            className="btn btn-ghost btn-xs gap-1.5 text-base-content/70 hover:text-base-content ml-auto"
            title={t('stats.shareTitle')}
          >
            <Share2 className="w-3.5 h-3.5" />
            {t('stats.share')}
          </button>
        </div>

        {!collapsed && (
          <>
            <div className="flex flex-wrap items-end gap-x-8 gap-y-2">
              <div>
                <div className="text-xs uppercase tracking-wide text-base-content/70">
                  {t('stats.achievements')}
                </div>
                <div className="text-lg font-semibold leading-tight">
                  {formatNumber(earnedAchievements)}
                </div>
              </div>
              <div>
                <div className="text-xs uppercase tracking-wide text-base-content/70">
                  {t('stats.totalXp')}
                </div>
                <div className="text-lg font-semibold leading-tight">
                  {formatNumber(totalXp)}
                </div>
              </div>
              <div>
                <div className="text-xs uppercase tracking-wide text-base-content/70">
                  {t('stats.totalTime')}
                </div>
                {/* `d` here is 24 hours of immersion, not a calendar day, so
                    the plain hour count is worth having one tap away. */}
                <button
                  type="button"
                  className={`tooltip tooltip-bottom cursor-help text-lg font-semibold leading-tight ${
                    totalTimeTipOpen ? 'tooltip-open' : ''
                  }`}
                  data-tip={t('stats.totalTimeHours', {
                    hours: formatNumber(totalMinutes / 60, {
                      maximumFractionDigits: 1,
                    }),
                  })}
                  onClick={() => setTotalTimeTipOpen((open) => !open)}
                  onBlur={() => setTotalTimeTipOpen(false)}
                >
                  {formatTotalTime(totalMinutes)}
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      <ShareStatsModal
        username={username}
        open={shareOpen}
        onClose={() => setShareOpen(false)}
      />
    </div>
  );
}

import { useState } from 'react';
import { useDateFormatting } from '../hooks/useDateFormatting';
import { useQuery } from '@tanstack/react-query';
import { Share2 } from 'lucide-react';
import { getUserAchievementsFn } from '../api/trackerApi';
import ShareStatsModal from './ShareStatsModal';
import { useLanguageStudy } from '../hooks/useStudy';
import { useStudyScope } from '../store/studyScope';

interface ProfileStatsBandProps {
  username: string;
}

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
  const { formatNumber } = useDateFormatting();
  // daisyUI tooltips are hover-only. Touch devices need an explicit toggle.
  const [totalTimeTipOpen, setTotalTimeTipOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);

  const scope = useStudyScope();
  const { data: study, chosenName } = useLanguageStudy();

  // Shares the query key with AchievementShowcaseWidget on the profile page
  const { data: achievements } = useQuery({
    queryKey: ['userAchievements', username],
    queryFn: () => getUserAchievementsFn(username),
    staleTime: 5 * 60 * 1000,
    enabled: !!username,
  });

  const sum = (field: 'minutes' | 'xp') =>
    (scope === 'stem' ? 0 : (study?.totals.languages[field] ?? 0)) +
    (scope === 'languages' ? 0 : (study?.totals.stem[field] ?? 0));
  const [totalMinutes, totalXp] = [sum('minutes'), sum('xp')];

  const earnedAchievements =
    achievements?.filter((a) => a.isEarned).length ?? 0;

  return (
    <div className="card w-full surface">
      <div className="card-body w-full p-4 sm:p-6 flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <h2 className="card-title whitespace-nowrap">Profile Stats</h2>
          {chosenName && scope !== 'stem' && (
            <span className="text-sm text-base-content/70">{chosenName}{scope === 'both' && ' and STEM'}</span>
          )}
          <button
            type="button"
            onClick={() => setShareOpen(true)}
            className="btn btn-ghost btn-xs gap-1.5 text-base-content/70 hover:text-base-content ml-auto"
            title="Share stats as an image"
          >
            <Share2 className="w-3.5 h-3.5" />
            Share
          </button>
        </div>

        <div className="flex flex-wrap items-end gap-x-8 gap-y-2">
          <div>
            <div className="text-xs uppercase tracking-wide text-base-content/70">
              Achievements
            </div>
            <div className="text-lg font-semibold leading-tight">
              {formatNumber(earnedAchievements)}
            </div>
          </div>
          <div>
            <div className="text-xs uppercase tracking-wide text-base-content/70">
              Total XP
            </div>
            <div className="text-lg font-semibold leading-tight">
              {formatNumber(totalXp)}
            </div>
          </div>
          <div>
            <div className="text-xs uppercase tracking-wide text-base-content/70">
              {scope === 'languages' ? 'Total Immersion Time' : 'Total Time'}
            </div>
            {/* `d` here is 24 hours of immersion, not a calendar day, so
                the plain hour count is worth having one tap away. */}
            <button
              type="button"
              className={`tooltip tooltip-bottom cursor-help text-lg font-semibold leading-tight ${
                totalTimeTipOpen ? 'tooltip-open' : ''
              }`}
              data-tip={`${formatNumber(totalMinutes / 60, { maximumFractionDigits: 1, })} hours`}
              onClick={() => setTotalTimeTipOpen((open) => !open)}
              onBlur={() => setTotalTimeTipOpen(false)}
            >
              {formatTotalTime(totalMinutes)}
            </button>
          </div>
        </div>
      </div>

      <ShareStatsModal
        username={username}
        open={shareOpen}
        onClose={() => setShareOpen(false)}
      />
    </div>
  );
}

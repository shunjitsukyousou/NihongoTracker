import { useState } from 'react';
import type { IAchievement } from '../../types';
import { RARITY_COLOR, rarityTint } from './rarity';
import { AchievementDetailModal } from './AchievementCard';
import { useDateFormatting } from '../../hooks/useDateFormatting';
import { achievementName } from '../../utils/achievementText';
import { achievementIcon } from '../../utils/achievementIcon';
import { RARITY_LABELS } from '../../constants/labels';
import AchievementGlyph from './AchievementGlyph';

/** An unlocked achievement in the activity of the profile. */
export default function AchievementFeedItem({ achievement }: { achievement: IAchievement }) {
  const { formatDate } = useDateFormatting();
  const [showDetail, setShowDetail] = useState(false);
  const { key, rarity, unlockedAt } = achievement;
  const color = RARITY_COLOR[rarity];

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => setShowDetail(true)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          setShowDetail(true);
        }
      }}
      className="flex items-center gap-3 rounded-2xl px-3 py-2.5 bg-base-200/60 border border-base-300 cursor-pointer hover:border-primary/40 hover:bg-base-200 transition"
    >
      <div className="shrink-0">
        <AchievementGlyph slug={achievementIcon(key)} pixels={26} color={color} />
      </div>

      <div className="flex-1 min-w-0">
        <div className="flex flex-wrap items-center gap-1.5 text-sm">
          <span className="text-base-content/70 text-xs">Achievement unlocked:</span>
          <span className="font-medium text-sm">{achievementName(key)}</span>
        </div>
        <div className="flex items-center gap-2 mt-0.5">
          <span
            className="text-xs px-1.5 py-0.5 rounded-full border font-semibold"
            style={{
              borderColor: rarityTint(rarity, '40'),
              background: rarityTint(rarity, '10'),
              color,
            }}
          >
            {RARITY_LABELS[rarity]}
          </span>
          {unlockedAt && (
            <span className="text-xs text-base-content/70">
              {formatDate(unlockedAt, { year: 'numeric', month: 'short', day: 'numeric' })}
            </span>
          )}
        </div>
      </div>

      {showDetail && <AchievementDetailModal achievement={achievement} onClose={() => setShowDetail(false)} />}
    </div>
  );
}

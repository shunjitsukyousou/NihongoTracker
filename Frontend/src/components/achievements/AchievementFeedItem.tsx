import { useState } from 'react';
import type { IAchievement } from '../../types';
import { RARITY_COLOR, rarityTint } from './rarity';
import { AchievementDetailModal } from './AchievementCard';
import { achievementName } from '../../utils/achievementText';
import { achievementIcon } from '../../utils/achievementIcon';
import { RARITY_LABELS } from '../../constants/labels';
import AchievementGlyph from './AchievementGlyph';

/** An unlocked achievement in the activity of the profile. */
export default function AchievementFeedItem({ achievement }: { achievement: IAchievement }) {
  const [showDetail, setShowDetail] = useState(false);
  const { key, rarity } = achievement;

  return (
    <>
      <button
        type="button"
        onClick={() => setShowDetail(true)}
        className="flex w-full cursor-pointer items-center gap-3 rounded-field px-2 py-2 text-left hover:bg-base-200/60 sm:px-3"
      >
        <span className="flex h-14 w-10 shrink-0 items-center justify-center rounded-field" style={{ background: rarityTint(rarity, '14') }}>
          <AchievementGlyph slug={achievementIcon(key)} pixels={24} color={RARITY_COLOR[rarity]} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">{achievementName(key)}</span>
          <span className="block text-sm text-base-content/70">Achievement · {RARITY_LABELS[rarity]}</span>
        </span>
      </button>
      {showDetail && <AchievementDetailModal achievement={achievement} onClose={() => setShowDetail(false)} />}
    </>
  );
}

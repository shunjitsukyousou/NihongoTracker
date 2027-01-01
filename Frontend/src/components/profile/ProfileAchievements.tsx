import { useState } from 'react';
import { Link } from 'react-router-dom';
import { RARITY_LABELS } from '../../constants/labels';
import { useAchievements } from '../../hooks/useAchievements';
import type { AchievementRarity, IAchievement } from '../../types';
import { achievementIcon } from '../../utils/achievementIcon';
import { achievementName } from '../../utils/achievementText';
import { AchievementDetailModal } from '../achievements/AchievementCard';
import AchievementGlyph from '../achievements/AchievementGlyph';
import { RARITY_COLOR, rarityTint } from '../achievements/rarity';
import SideCard, { SIDE_LINK } from './SideCard';

const COUNT = 6;
const RAREST_FIRST: AchievementRarity[] = ['secret', 'legendary', 'epic', 'rare', 'uncommon', 'common'];

/** The rarest achievements that the owner has. */
export default function ProfileAchievements({ username }: { username: string }) {
  const { data, isLoading } = useAchievements();
  const [selected, setSelected] = useState<IAchievement | null>(null);
  const earned = (data ?? []).filter((achievement) => achievement.isEarned);
  if (!isLoading && !earned.length) return null;
  const rarest = [...earned].sort((a, b) => RAREST_FIRST.indexOf(a.rarity) - RAREST_FIRST.indexOf(b.rarity)).slice(0, COUNT);
  return (
    <SideCard
      title="Achievements"
      action={
        <Link to={`/user/${username}/achievements`} className={SIDE_LINK}>
          View all {earned.length || ''}
        </Link>
      }
    >
      {isLoading ? (
        <div className="skeleton h-12 rounded-box" />
      ) : (
        <ul className="grid grid-cols-6 gap-2">
          {rarest.map((achievement) => {
            const { key, rarity } = achievement;
            const name = `${achievementName(key)} (${RARITY_LABELS[rarity]})`;
            return (
              <li key={key} className="max-w-16">
                <button
                  type="button"
                  aria-label={name}
                  title={name}
                  onClick={() => setSelected(achievement)}
                  className="flex aspect-square w-full cursor-pointer items-center justify-center rounded-field border"
                  style={{ background: rarityTint(rarity, '14'), borderColor: rarityTint(rarity, '40') }}
                >
                  <AchievementGlyph slug={achievementIcon(key)} pixels={26} color={RARITY_COLOR[rarity]} />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {selected && <AchievementDetailModal achievement={selected} onClose={() => setSelected(null)} />}
    </SideCard>
  );
}

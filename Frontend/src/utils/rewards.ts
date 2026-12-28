import type { Milestone, Reward } from '../api/rewardsApi';
import { RARITY_COLOR } from '../components/achievements/rarity';
import { RARITY_LABELS } from '../constants/labels';
import { minutesText } from '../stem/labels';
import type { RevealCard } from '../store/rewardReveal';
import type { AchievementRarity } from '../types';
import { achievementIcon } from './achievementIcon';
import { achievementDescription, achievementName, achievementRule } from './achievementText';
import { languageName } from './immersionLanguages';
import { getMediaDisplayTitle } from './mediaTitle';
import { numberText } from './numberText';
import { dayText } from './period';

const GOLD = '#fbbf24';

export const speedText = (charsPerHour: number) => `${numberText(charsPerHour)} characters per hour`;

const BLUE = '#60a5fa';

/** The first amount of each total that deserves more confetti. */
const LARGE: Record<Milestone['total'], number> = { chars: 1_000_000, title: 100, exercises: 1000, stem: 100 };

function milestoneCard(milestone: Milestone): RevealCard {
  const amount = numberText(milestone.amount);
  const shared = {
    id: `${milestone.id}:${milestone.amount}`,
    heading: 'Milestone',
    color: BLUE,
    size: milestone.amount >= LARGE[milestone.total] ? 'large' : 'medium',
  } as const;
  switch (milestone.total) {
    case 'chars':
      return { ...shared, name: `${amount} characters`, description: `Everything you read in ${languageName(milestone.language)}`, icon: 'open-book' };
    case 'title':
      return { ...shared, name: `${amount} hours in one title`, description: getMediaDisplayTitle(milestone.media, ''), icon: 'hourglass' };
    case 'exercises':
      return { ...shared, name: `${amount} exercises`, description: 'All your STEM exercises, with the reviews', icon: 'pencil' };
    case 'stem':
      return { ...shared, name: `${amount} hours of STEM`, description: 'All the time that you studied STEM', icon: 'atlas' };
  }
}

const RARITY_SIZE: Record<AchievementRarity, RevealCard['size']> = {
  common: 'small',
  uncommon: 'small',
  rare: 'medium',
  epic: 'large',
  legendary: 'huge',
  secret: 'large',
};

function achievementCard(key: string, rarity: AchievementRarity): RevealCard {
  const [description, rule] = [achievementDescription(key), achievementRule(key)];
  return {
    id: `achievement:${key}`,
    heading: 'Achievement unlocked',
    name: achievementName(key),
    badge: RARITY_LABELS[rarity],
    description,
    note: rule === description ? undefined : rule,
    icon: achievementIcon(key),
    color: RARITY_COLOR[rarity],
    size: RARITY_SIZE[rarity],
  };
}

/** The card of the animation for a reward. */
export function rewardCard(reward: Reward): RevealCard {
  if (reward.kind === 'milestone') return milestoneCard(reward);
  if (reward.kind === 'achievement') return achievementCard(reward.key, reward.rarity);
  const shared = { heading: 'New personal record', color: GOLD, size: 'medium' } as const;
  if (reward.record === 'speed') {
    const { now, before, language } = reward;
    const title = getMediaDisplayTitle(now.media, now.description);
    return {
      ...shared,
      id: `speed:${now.logId}`,
      name: `Fastest reading session in ${languageName(language)}`,
      badge: speedText(now.charsPerHour),
      description: title,
      note: before ? `Before: ${numberText(before.charsPerHour)}, ${dayText(before.day)}` : undefined,
      icon: 'sprint',
    };
  }
  const { record, now, before } = reward;
  return {
    ...shared,
    id: `${record}:${now.from}`,
    name: record === 'day' ? 'Longest day of study' : 'Best week of study',
    badge: minutesText(now.minutes),
    description: record === 'day' ? dayText(now.from) : `${dayText(now.from)} to ${dayText(now.to)}`,
    note: before ? `Before: ${minutesText(before.minutes)}, ${record === 'day' ? '' : 'week of '}${dayText(before.from)}` : undefined,
    icon: record === 'day' ? 'sun' : 'calendar',
  };
}

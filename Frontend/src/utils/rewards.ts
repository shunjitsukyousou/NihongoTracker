import type { Reward } from '../api/rewardsApi';
import { minutesText } from '../stem/labels';
import type { RevealCard } from '../store/rewardReveal';
import { languageName } from './immersionLanguages';
import { getMediaDisplayTitle } from './mediaTitle';
import { numberText } from './numberText';
import { dayText } from './period';

const GOLD = '#fbbf24';

export const speedText = (charsPerHour: number) => `${numberText(charsPerHour)} characters per hour`;

/** The card of the animation for a reward. */
export function rewardCard(reward: Reward): RevealCard {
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

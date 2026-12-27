import type { IMediaDocument } from '../types';
import { numberText } from './numberText';
import { episodeMinutes, workLeft } from './immersionListStats';
import { formatPlayTime } from './playTime';
import { plural } from './plural';

export const TIME_CHOICES = [
  { minutes: 30, label: '30 min' },
  { minutes: 60, label: '1 h' },
  { minutes: 120, label: '2 h' },
  { minutes: 180, label: '3 h' },
];
const MAX_MINUTES = 24 * 60;

/** Reads the free time of the owner. Null is no valid time. */
export function readFreeMinutes(text: string): number | null {
  const minutes = Number(text);
  return text.trim() && Number.isInteger(minutes) && minutes >= 1 && minutes <= MAX_MINUTES ? minutes : null;
}

/** What the owner can do of one title in the free time. */
export interface TonightPlan {
  minutes: number;
  /** True when the time is enough for the rest of the title. */
  isRest: boolean;
  chars?: number;
  episodes?: number;
}

interface Speeds {
  /** Characters per hour of the owner, for a title without a speed of its own. */
  charsPerHour: number;
  characterCounts?: Record<string, number>;
}

/** Null when nothing of the title fits, when nothing is left, or when no source gives its length. */
export function planTonight(media: IMediaDocument, free: number, speeds: Speeds): TonightPlan | null {
  const left = workLeft(media, speeds.characterCounts);
  if (left.chars !== null) {
    const speed = media.charsPerHour || speeds.charsPerHour;
    if (left.chars <= 0 || speed <= 0) return null;
    const minutes = (left.chars / speed) * 60;
    if (minutes <= free) return { minutes, isRest: true, chars: left.chars };
    return { minutes: free, isRest: false, chars: (speed * free) / 60 };
  }
  if (left.episodes !== null) {
    const length = episodeMinutes(media);
    const episodes = Math.min(left.episodes, Math.floor(free / length));
    return episodes > 0 ? { minutes: episodes * length, isRest: episodes === left.episodes, episodes } : null;
  }
  // A movie has no parts.
  const minutes = left.watchMinutes;
  return minutes !== null && minutes > 0 && minutes <= free ? { minutes, isRest: true } : null;
}

/** Such as "2 episodes, about 48 min". */
export function planText(plan: TonightPlan): string {
  // An estimate with exact digits looks more certain than it is.
  const chars = plan.chars && (plan.chars < 1000 ? plan.chars : Math.round(plan.chars / 100) * 100);
  const amount = plan.episodes
    ? `${plan.episodes} ${plural(plan.episodes, 'episode', 'episodes')}`
    : chars
      ? `${numberText(Math.round(chars))} characters`
      : null;
  const time = `about ${formatPlayTime(Math.max(1, Math.round(plan.minutes)) * 60)}`;
  const text = amount ? `${amount}, ${time}` : time;
  return plan.isRest ? `Fits to the end: ${text}` : `A part of it: ${text}`;
}

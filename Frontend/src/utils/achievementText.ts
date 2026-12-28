import achievements from '../text/achievements.json';

interface AchievementText {
  name: string;
  description: string;
  /** What to do for a secret one. Show it only after the unlock. */
  fullDescription?: string;
  /** A secret one shows only this before the unlock. */
  hint?: string;
}

const TEXTS: Record<string, AchievementText> = achievements;

/** The server knows only the keys, and `text/achievements.json` has the texts. */
export const achievementName = (key: string) => TEXTS[key]?.name ?? '';

export const achievementDescription = (key: string) => TEXTS[key]?.description ?? '';

/** What the owner did for an unlocked achievement. */
export const achievementRule = (key: string) => TEXTS[key]?.fullDescription ?? achievementDescription(key);

export const achievementHint = (key: string) => TEXTS[key]?.hint ?? '';

import achievements from '../text/achievements.json';

interface AchievementLike {
  key?: string;
  name?: string;
  description?: string;
  hint?: string;
}

type AchievementField = 'name' | 'description' | 'hint' | 'fullDescription';

const TEXTS: Record<string, Partial<Record<AchievementField, string>>> =
  achievements;

/**
 * `text/achievements.json` has the texts by the stable `key` of the achievement. The values of the
 * API are the fallback: it withholds the text of a secret achievement until the user unlocks it.
 */
function lookup(
  achievement: AchievementLike | null | undefined,
  field: AchievementField
): string {
  if (!achievement) return '';

  const text = achievement.key && TEXTS[achievement.key]?.[field];
  if (text) return text;

  // The API has no `fullDescription`. The caller then uses the public description.
  return field === 'fullDescription' ? '' : (achievement[field] ?? '');
}

export function getAchievementName(
  achievement: AchievementLike | null | undefined
): string {
  return lookup(achievement, 'name');
}

export function getAchievementDescription(
  achievement: AchievementLike | null | undefined
): string {
  return lookup(achievement, 'description');
}

export function getAchievementHint(
  achievement: AchievementLike | null | undefined
): string {
  return lookup(achievement, 'hint');
}

/**
 * The spelled-out description of a secret, for the user who unlocked it.
 *
 * Secrets describe themselves vaguely in public so they stay a surprise. Only
 * `isOwnUnlock` payloads should reach this. Falls back to the public line for
 * achievements that have nothing extra to say.
 */
export function getAchievementFullDescription(
  achievement: AchievementLike | null | undefined
): string {
  return (
    lookup(achievement, 'fullDescription') || lookup(achievement, 'description')
  );
}

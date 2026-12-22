import { catalogText } from '../text/catalog';
import notifications from '../text/notifications.json';
import {
  getAchievementDescription,
  getAchievementName,
} from './achievementText';

interface NotificationLike {
  label: string;
  labelKey?: string;
  body?: string;
  bodyKey?: string;
  meta?: Record<string, string>;
}

/**
 * The server stores a notification with its text and a key of `text/notifications.json`.
 * The stored text shows when the key is missing or unknown, or when a value is missing.
 */
function resolve(
  key: string | undefined,
  fallback: string,
  meta: Record<string, string> | undefined
): string {
  if (!key) return fallback;

  const params: Record<string, string | number> = { ...meta };

  // `meta` holds only strings, but the count selects the singular or plural form.
  if (meta?.count !== undefined) {
    params.count = Number(meta.count);
  }

  if (meta?.achievementKey) {
    const name = getAchievementName({ key: meta.achievementKey });
    const description = getAchievementDescription({ key: meta.achievementKey });

    // Left unset for an unknown achievement, so the check below keeps the stored text.
    if (name) params.name = name;
    if (description) params.description = description;
  }

  const text = catalogText(notifications, key, params);
  return text === undefined || text.includes('{{') ? fallback : text;
}

export function getNotificationLabel(item: NotificationLike): string {
  return resolve(item.labelKey, item.label, item.meta);
}

export function getNotificationBody(item: NotificationLike): string {
  return resolve(item.bodyKey, item.body ?? '', item.meta);
}

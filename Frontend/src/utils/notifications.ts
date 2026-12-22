import {
  Award,
  Bell,
  Flag,
  Flame,
  Megaphone,
  Target,
  TrendingUp,
  Trophy,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { INotificationListItem, NotificationType } from '../types';

type NotificationKind = NotificationType;

const ICONS: Record<NotificationKind, LucideIcon> = {
  vn_ending_approved: Flag,
  vn_ending_rejected: Flag,
  achievement_unlocked: Trophy,
  level_up: Award,
  goal_completed: Target,
  streak_lost: Flame,
  insights_digest: TrendingUp,
  changelog: Megaphone,
  system: Bell,
};

/** Soft accent for the standalone icon tile (shown when there is no avatar). */
const ACCENTS: Partial<Record<NotificationKind, string>> = {
  achievement_unlocked: 'text-warning bg-warning/10',
  level_up: 'text-warning bg-warning/10',
  goal_completed: 'text-success bg-success/10',
  vn_ending_approved: 'text-success bg-success/10',
  vn_ending_rejected: 'text-error bg-error/10',
  streak_lost: 'text-error bg-error/10',
  insights_digest: 'text-accent bg-accent/10',
  changelog: 'text-primary bg-primary/10',
};

/**
 * Solid accent for the small badge that overlaps the avatar. It must be opaque:
 * a translucent background lets the avatar show through and the icon vanishes.
 */
const BADGE_ACCENTS: Partial<Record<NotificationKind, string>> = {
  achievement_unlocked: 'bg-warning text-warning-content',
  level_up: 'bg-warning text-warning-content',
  goal_completed: 'bg-success text-success-content',
  vn_ending_approved: 'bg-success text-success-content',
  vn_ending_rejected: 'bg-error text-error-content',
  streak_lost: 'bg-error text-error-content',
  insights_digest: 'bg-accent text-accent-content',
  changelog: 'bg-primary text-primary-content',
  system: 'bg-neutral text-neutral-content',
};

export function getNotificationIcon(type?: string): LucideIcon {
  return ICONS[(type ?? 'system') as NotificationKind] ?? Bell;
}

export function getNotificationAccent(type?: string): string {
  return (
    ACCENTS[(type ?? 'system') as NotificationKind] ??
    'text-base-content/70 bg-base-300'
  );
}

export function getNotificationBadgeAccent(type?: string): string {
  return (
    BADGE_ACCENTS[(type ?? 'system') as NotificationKind] ??
    'bg-neutral text-neutral-content'
  );
}

/**
 * Stored notifications carry their own `link`. The derived changelog
 * notification needs a fallback.
 */
export function getNotificationLink(item: INotificationListItem): string {
  if (item.link) {
    return item.link;
  }
  return '/';
}

/** Show the actor avatar only when there is a real actor behind the event. */
export function getNotificationAvatar(
  item: INotificationListItem
): { username: string; avatar?: string } | null {
  const username = item.meta?.username;
  if (!username) {
    return null;
  }

  return { username, avatar: item.meta?.avatar };
}

const MAX_BADGE_COUNT = 99;

export function formatBadgeCount(count: number): string {
  return count > MAX_BADGE_COUNT ? `${MAX_BADGE_COUNT}+` : `${count}`;
}

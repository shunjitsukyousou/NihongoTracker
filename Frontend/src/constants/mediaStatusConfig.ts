import { Ban, CircleCheck, Clock, Play, Star, type LucideIcon } from 'lucide-react';
import type { MediaStatus } from '../utils/immersionList';
import { MEDIA_STATUS_LABELS } from './labels';

interface MediaStatusConfig {
  label: string;
  badgeClass: string;
  buttonClass: string;
  textClass: string;
  icon: LucideIcon;
}

/** The label, the icon, and the color classes of each status of a title, in the order of the menus. */
export const MEDIA_STATUS_CONFIG: Record<MediaStatus, MediaStatusConfig> = {
  completed: {
    label: MEDIA_STATUS_LABELS.completed,
    badgeClass: 'badge-success',
    buttonClass: 'btn-success',
    textClass: 'text-success',
    icon: CircleCheck,
  },
  dropped: {
    label: MEDIA_STATUS_LABELS.dropped,
    badgeClass: 'badge-error',
    buttonClass: 'btn-error',
    textClass: 'text-error',
    icon: Ban,
  },
  paused: {
    label: MEDIA_STATUS_LABELS.paused,
    badgeClass: 'badge-warning',
    buttonClass: 'btn-warning',
    textClass: 'text-warning',
    icon: Clock,
  },
  planning: {
    label: MEDIA_STATUS_LABELS.planning,
    badgeClass: 'badge-info',
    buttonClass: 'btn-info',
    textClass: 'text-info',
    icon: Star,
  },
  in_progress: {
    label: MEDIA_STATUS_LABELS.in_progress,
    badgeClass: 'badge-primary',
    buttonClass: 'btn-primary',
    textClass: 'text-primary',
    icon: Play,
  },
};

export const MEDIA_STATUS_ENTRIES = Object.entries(MEDIA_STATUS_CONFIG) as [MediaStatus, MediaStatusConfig][];

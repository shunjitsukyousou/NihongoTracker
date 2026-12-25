import type { SavedBackup } from '../api/trackerApi';
import { formatDateInTimezone } from './timezone';

export const backupDayText = (day: string) =>
  formatDateInTimezone(`${day}T00:00:00Z`, 'UTC', { year: 'numeric', month: 'short', day: 'numeric' });

/** More than one backup can come from the same day, so the time tells them apart. */
export const backupMomentText = ({ at, day }: SavedBackup, timezone: string) =>
  at
    ? formatDateInTimezone(at, timezone, { year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
    : backupDayText(day);

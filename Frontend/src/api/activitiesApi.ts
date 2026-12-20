import api from './axiosConfig';
import { ISocialActivity } from '../types';

type ActivityFeedScope = 'following' | 'global' | 'user';

export async function getActivityFeedFn(params: {
  scope: ActivityFeedScope;
  before?: string;
  limit?: number;
  username?: string;
  /** Comma-separated activity types, for example `post`. */
  types?: string;
  /** Comma-separated activity types to leave out. */
  excludeTypes?: string;
}): Promise<{
  activities: ISocialActivity[];
  nextCursor: string | null;
  /** User feeds only: the pinned post, sent with the first page. */
  pinned?: ISocialActivity | null;
}> {
  const { data } = await api.get('/activities', { params });
  return data;
}

/** Pin an own activity to the top of the profile. A new pin replaces the previous one. */
export async function pinActivityFn(activityId: string): Promise<void> {
  await api.put(`/activities/${activityId}/pin`);
}

export async function unpinActivityFn(): Promise<void> {
  await api.delete('/activities/pin');
}

/** Return the feed activity of a log, and create it when the log has none. */
export async function ensureLogActivityFn(
  logId: string
): Promise<{ activityId: string }> {
  const { data } = await api.post(`/activities/logs/${logId}`);
  return data;
}

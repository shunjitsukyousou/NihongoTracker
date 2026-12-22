import api from '../api/axiosConfig';
import { useUserDataStore } from '../store/userData';
import { isNativeApp } from '../utils/nativeRuntime';
import type { ILog, SearchResultType } from '../types';
import { getStemExercisesFn, getStemLogsFn, getStemResourceFn, getStemResourcesFn, getStemReviewsFn, getStemStatsFn, getStemTopicsFn } from '../api/stemApi';
import { getGanttDataFn, getImmersionListFn, getImmersionListStatsFn, getUserFn, getUserStatsFn } from '../api/trackerApi';
import { getInsightsFn } from '../api/insightsApi';
import { getLevelsFn } from '../api/levelsApi';
import { getStudyFn } from '../api/studyApi';
import { LOG_PAGE, RECENT_LOGS, weekFilter } from '../stem/filters';
import { activeResources } from '../stem/resourceProgress';
import { dayOf } from '../stem/studyDays';
import { statsLanguageOf } from '../store/statsLanguage';
import { wholePeriod } from '../utils/period';
import { rememberMedia } from './mediaCache';
import { pruneImageCache } from './imageCache';
import { pruneApiCache } from './offlineStore';
import { refreshOfflineAccount } from './offlineQueue';

const MAX_MEDIA_DETAILS = 10;

const MAX_RESOURCES = 10;

const PERIODS = ['total', 'today', 'week', 'month', 'year'] as const;

/** The months that the insights compare at first. */
const INSIGHT_MONTHS = 6;

/** Loads what the STEM home and the log form need, so both open away from the computer. */
async function prefetchStem(sameAccount: () => boolean) {
  const settings = useUserDataStore.getState().user?.settings;
  const week = weekFilter({
    timezone: settings?.timezone || 'UTC',
    dayStartHour: settings?.dayStartHour ?? 0,
    weekStartsOn: settings?.weekStartsOn ?? 1,
  });
  const [resources] = await Promise.allSettled([
    getStemResourcesFn(),
    getStemTopicsFn(),
    getStemReviewsFn(),
    getLevelsFn(),
    getStudyFn(),
    getStemLogsFn(RECENT_LOGS),
    getStemLogsFn(week),
    getStemLogsFn({ page: 1, limit: LOG_PAGE }),
  ]);
  if (resources.status !== 'fulfilled') return;
  for (const { _id: id } of activeResources(resources.value, MAX_RESOURCES)) {
    if (!sameAccount()) return;
    await Promise.allSettled([getStemResourceFn(id), getStemExercisesFn({ resource: id })]);
  }
}

/** Loads each period of the statistics pages without filters, in the language of the switcher. */
async function prefetchStatistics(sameAccount: () => boolean) {
  const { username, settings } = useUserDataStore.getState().user!;
  const timezone = settings?.timezone || 'UTC';
  const dayStartHour = settings?.dayStartHour ?? 0;
  const weekStartsOn = settings?.weekStartsOn ?? 1;
  const today = dayOf(new Date(), { timezone, dayStartHour, weekStartsOn });
  const language = statsLanguageOf(settings?.immersionLanguages ?? []);
  for (const period of PERIODS) {
    if (!sameAccount()) return;
    await Promise.allSettled([
      getStemStatsFn(wholePeriod(period, today, weekStartsOn)),
      getUserStatsFn(username, { language, timeRange: period, timezone, dayStartHour }),
    ]);
  }
  if (!sameAccount()) return;
  await Promise.allSettled([
    getUserFn(username, language),
    getGanttDataFn(username, { language, timezone }),
    getInsightsFn(INSIGHT_MONTHS, language),
    getImmersionListFn(username),
    getImmersionListStatsFn(username, language),
  ]);
}

let prefetching = false;
let lastFetchedAt = 0;
let lastAccount = '';

export async function prefetchPersonalData() {
  const user = useUserDataStore.getState().user;
  if (!isNativeApp() || !navigator.onLine || !user || prefetching) return;
  if (lastAccount === user._id && Date.now() - lastFetchedAt < 15 * 60000)
    return;
  prefetching = true;
  const sameAccount = () => useUserDataStore.getState().user?._id === user._id;
  try {
    const requests = [
      api.get(`users/${user.username}`),
      api.get<ILog[]>(`users/${user.username}/logs`, {
        params: { page: 1, limit: 20 },
      }),
      api.get<ILog[]>(`users/${user.username}/recentlogs`, {
        params: { limit: 10 },
      }),
      api.get(`users/${user.username}/dashboard`),
      api.get('users/me/customization'),
    ];
    const results = await Promise.allSettled(requests);
    if (!sameAccount()) return;
    // Detail requests run one at a time. Limit them so a resume does not
    // send hundreds of requests over a mobile connection.
    const logs = results[1];
    if (logs.status === 'fulfilled' && Array.isArray(logs.value.data)) {
      const media = new Set<string>();
      for (const log of logs.value.data as ILog[]) {
        if (log.mediaId && log.media)
          media.add(`${log.media.type}/${log.mediaId}`);
      }
      for (const path of [...media].slice(0, MAX_MEDIA_DETAILS)) {
        if (!sameAccount()) return;
        const result = await api
          .get<SearchResultType>(`media/${path}`)
          .catch(() => null);
        if (result && sameAccount()) await rememberMedia([result.data]);
      }
    }
    await prefetchStem(sameAccount);
    if (sameAccount()) await prefetchStatistics(sameAccount);
    if (sameAccount()) {
      await refreshOfflineAccount();
      lastAccount = user._id;
      lastFetchedAt = Date.now();
    }
    await pruneImageCache(user._id);
    await pruneApiCache(user._id);
  } finally {
    prefetching = false;
  }
}

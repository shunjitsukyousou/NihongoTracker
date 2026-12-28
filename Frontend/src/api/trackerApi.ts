import type { BookSource } from '../hooks/useBookSource';
import axiosInstance from './axiosConfig';
import { revealAchievements } from '../store/achievementReveal';
import { offerFinishCard } from '../store/finishCard';
import { celebrateLog } from '../store/logCelebration';
import type { LanguageColor } from '../utils/languageColors';
import { offerTitle } from '../utils/untitledLog';
import {
  ILoginResponse,
  ICreateLog,
  ILog,
  IUser,
  ILogsParams,
  IMediaDocument,
  IImmersionList,
  ICurrentMediaItem,
  IWrappedStats,
  IYearReport,
  StoryMoment,
  IAverageColor,
  IUserStats,
  IUpdateLogRequest,
  IDailyGoal,
  IDailyGoalsResponse,
  ILongTermGoal,
  ILongTermGoalsResponse,
  IJitenResponse,
  ITag,
  SearchResultType,
  ProfileWidgetLayout,
  HomeBlockId,
  ICustomizationOptionsResponse,
  IUserCustomization,
  IGanttMediaItem,
  IGenreReport,
  IMakerReport,
  IAchievement,
  ILogCelebration,
  IPendingAchievement,
  IFavoriteEntry,
  MediaListMediaType,
  IHiddenRecentMediaItem,
  IImmersionForecast,
  IImmersionForecastsResponse,
  IImmersionPresence,
} from '../types';

import { rememberFailedSources } from '../store/failedSources';

const api = axiosInstance;

/**
 * Loads the account that the app uses. The app has no sign-in, so the server
 * always answers with its local owner.
 */
export async function loadLocalOwnerFn(): Promise<ILoginResponse> {
  const { data } = await api.get<ILoginResponse>('users/me');
  return data;
}

/** `language` limits the statistics of the profile to one language. */
export async function getUserFn(username: string, language?: string): Promise<IUser> {
  const { data } = await api.get<IUser>(`users/${username}`, { params: language ? { language } : undefined });
  return data;
}

export async function updateUserFn(updateValues: FormData): Promise<ILoginResponse> {
  const { data } = await api.put<ILoginResponse>(`/users`, updateValues, {
    headers: {
      'Content-Type': 'multipart/form-data',
    },
  });
  return data;
}

export const updateLogFn = async (id: string, data: IUpdateLogRequest) => {
  const response = await api.patch(`/logs/${id}`, data);
  return response.data;
};

export async function updateLogsBulkFn(ids: string[], updates: IUpdateLogRequest) {
  const { data } = await api.patch<{ updatedCount: number }>('logs/bulk', { ids, updates });
  return data;
}

export async function searchMediaFn(params: {
  type: string;
  search: string;
  /** Languages of a book search, separated by commas. The default is the languages of the user. */
  language?: string;
  /** The source of a book search. */
  source?: BookSource;
  ids?: number[];
  page?: number;
  perPage?: number;
}): Promise<SearchResultType[]> {
  const answer = await api.get<SearchResultType[]>(`media/search`, {
    params,
  });
  rememberFailedSources(params.search, answer.headers);
  return answer.data || [];
}

export async function multiSearchMediaFn(params: {
  search: string;
  perPage?: number;
}): Promise<SearchResultType[]> {
  const answer = await api.get<SearchResultType[]>(`media/multi-search`, {
    params,
  });
  rememberFailedSources(params.search, answer.headers);
  return answer.data || [];
}

/** The known titles with a text in one of their names, as `type:contentId`. */
export async function getTitleMatchesFn(search: string) {
  return (await api.get<string[]>('media/matches', { params: { search } })).data;
}

/** Replaces the nicknames of a title, and gives them without repeated ones. */
export async function setNicknamesFn(type: string, mediaId: string, nicknames: string[]) {
  return (await api.put<{ nicknames: string[] }>(`media/${type}/${mediaId}/nicknames`, { nicknames })).data.nicknames;
}

type TitleCover = Pick<IMediaDocument, 'contentImage' | 'isAdult' | 'isAdultImage' | 'sourceCover'>;

/** Replaces the cover of a title with a picture that `shrinkPhoto` made. */
export async function setCoverFn(type: string, mediaId: string, picture: Blob, isAdult: boolean) {
  const { data } = await api.put<TitleCover>(`media/${type}/${mediaId}/cover`, picture, {
    params: { adult: isAdult },
    headers: { 'Content-Type': picture.type },
  });
  return data;
}

export async function markCoverFn(type: string, mediaId: string, isAdult: boolean) {
  return (await api.patch<TitleCover>(`media/${type}/${mediaId}/cover`, { isAdult })).data;
}

export interface TitleChange {
  field: string;
  old: unknown;
  new: unknown;
}

export interface TitleUpdate {
  /** False when the source does not have the title anymore. */
  found: boolean;
  changes: TitleChange[];
  /** The status that a new length gives, or null when it stays. */
  status: 'completed' | 'in_progress' | null;
  /** The characters that Jiten counts. The app does not save them. */
  characters: { old: number | null; new: number | null } | null;
}

/** Reads a title from its source again, without a change of the saved one. */
export async function previewTitleUpdateFn(type: string, mediaId: string) {
  return (await api.get<TitleUpdate>(`media/${type}/${mediaId}/update`)).data;
}

/** Saves what the last preview showed. */
export async function saveTitleUpdateFn(type: string, mediaId: string) {
  await api.post(`media/${type}/${mediaId}/update`);
}

/** The name, the cover, and the author of a page for a log of free reading. */
export async function readLinkFn(url: string) {
  return (await api.get<IMediaDocument>('media/utils/link', { params: { url } })).data;
}

/** What the owner types for a title that no source has. Null means unknown. */
export interface OwnTitleValues {
  name: string;
  characters: number | null;
  pageCount: number | null;
  language: string;
  /** Only free reading has it. */
  author?: string;
}

export async function addOwnTitleFn(type: string, values: OwnTitleValues) {
  return (await api.post<IMediaDocument>('own-titles', { type, ...values })).data;
}

export async function changeOwnTitleFn(mediaId: string, values: OwnTitleValues) {
  return (await api.put<IMediaDocument>(`own-titles/${mediaId}`, values)).data;
}

export async function deleteOwnTitleFn(mediaId: string) {
  await api.delete(`own-titles/${mediaId}`);
}

/** Goes back to the cover of the source. */
export async function resetCoverFn(type: string, mediaId: string) {
  return (await api.delete<TitleCover>(`media/${type}/${mediaId}/cover`)).data;
}

export async function getMediaFn(
  mediaId: string,
  mediaType: string,
  username?: string
): Promise<IMediaDocument & { jiten?: IJitenResponse }> {
  if (!mediaId || !mediaType) {
    throw new Error('Both mediaId and mediaType are required');
  }
  const { data } = await api.get<IMediaDocument & { jiten?: IJitenResponse }>(
    `media/${mediaType}/${mediaId}`,
    {
      params: username ? { username } : undefined,
    }
  );
  return data;
}

export async function getUserLogsFn(username: string, params?: ILogsParams) {
  const { data } = await api.get<ILog[]>(`users/${username}/logs`, { params });
  return data;
}

/** The language that a new log of a title starts with. */
export async function getTitleLanguageFn(type: string, mediaId: string) {
  const { data } = await api.get<{ language: string }>('logs/language', { params: { type, mediaId } });
  return data.language;
}

export const createLogFn = (logValues: ICreateLog) => createLogOnceFn(logValues);

/** Creates a log. A second request with the same `key` gives the log of the first one. */
export async function createLogOnceFn(logValues: ICreateLog, key?: string) {
  // Ensure date is properly serialized with timezone information
  const logData = {
    ...logValues,
    date: logValues.date
      ? logValues.date instanceof Date
        ? logValues.date.toISOString()
        : logValues.date
      : new Date().toISOString(),
  };
  const { data } = await api.post<
    ILog & {
      newAchievements?: IAchievement[];
      celebration?: ILogCelebration;
      justFinished?: boolean;
    }
  >(`logs`, logData, key ? { headers: { 'Idempotency-Key': key } } : undefined);
  // Celebrate/reveal here rather than per-caller so every log entry point
  // (log screen, quick log, playlist batches) gets
  // the full feedback sequence.
  celebrateLog(data?.celebration);
  offerFinishCard(data?.justFinished, data.type, data.mediaId);
  revealAchievements(data?.newAchievements);
  offerTitle(data);
  return data;
}

export async function deleteLogFn(id: string) {
  const { data } = await api.delete(`logs/${id}`);
  return data;
}

export async function getImmersionListFn(
  username: string,
  params?: {
    completed?: 'completed';
    status?:
      | 'completed'
      | 'dropped'
      | 'paused'
      | 'planning'
      | 'all'
      | 'in_progress';
  }
) {
  const { data } = await api.get<IImmersionList>(
    `users/${username}/immersionlist`,
    { params }
  );
  return data;
}

export interface IImmersionListStatsData {
  readingSpeed: {
    charsPerHour: number | null;
    hours: number;
    /** Days of logs used, or null when all logs were needed. */
    windowDays: number | null;
  };
  /** Average daily reading and watching over `days` recent days. */
  pace: {
    charsPerDay: number;
    watchMinutesPerDay: number;
    days: number;
  };
  /** Jiten character counts keyed by `type:contentId`. */
  characterCounts: Record<string, number>;
}

export async function getImmersionListStatsFn(username: string, language?: string) {
  const { data } = await api.get<IImmersionListStatsData>(
    `users/${username}/immersionlist/stats`,
    { params: language ? { language } : undefined }
  );
  return data;
}

export async function getCurrentMediaFn(username: string) {
  const { data } = await api.get<ICurrentMediaItem[]>(
    `users/${username}/current-media`
  );
  return data;
}

export async function getImmersionPresenceFn(username: string) {
  const { data } = await api.get<IImmersionPresence>(
    `users/${encodeURIComponent(username)}/immersion-presence`
  );
  return data;
}

export interface MediaStatusAnswer {
  mediaId: string;
  type: IMediaDocument['type'];
  status: NonNullable<IMediaDocument['mediaStatus']> | null;
  isCompleted: boolean;
  completedAt: string | null;
  autoCompleteSuppressed: boolean;
  pass: number;
  repeatCount: number;
  trackedRepeats: number;
  finishDates: string[];
  score: number | null;
  /** This change finished the title. */
  justFinished?: boolean;
  newAchievements?: IAchievement[];
}

interface StatusChange {
  mediaId: string;
  type: IMediaDocument['type'];
  completed?: boolean;
  status?: 'completed' | 'dropped' | 'paused' | 'planning' | 'in_progress';
  source?: 'manual' | 'auto';
}

/** Changes the status of one title, and shows its card when this finishes it. */
export async function updateMediaCompletionStatusFn(payload: StatusChange) {
  const data = await setMediaStatusFn(payload);
  offerFinishCard(data?.justFinished, payload.type, payload.mediaId);
  return data;
}

/** Changes the status of a title without a card, for a change of many titles. */
export async function setMediaStatusFn(payload: StatusChange) {
  const { data } = await api.post<MediaStatusAnswer>(`users/media/status`, payload);
  revealAchievements(data?.newAchievements);
  return data;
}

/** The owner continues a quiet title, so the list does not show it as cold for some weeks. */
export async function keepTitleFn(type: IMediaDocument['type'], mediaId: string) {
  const path = `users/media/${encodeURIComponent(type)}/${encodeURIComponent(mediaId)}/keep`;
  return (await api.post<MediaStatusAnswer>(path)).data;
}

export async function setScoreFn(type: IMediaDocument['type'], mediaId: string, score: number | null) {
  const path = `users/media/${encodeURIComponent(type)}/${encodeURIComponent(mediaId)}/score`;
  return (await api.put<MediaStatusAnswer>(path, { score })).data;
}

const repeatPath = (type: IMediaDocument['type'], mediaId: string) =>
  `users/media/${encodeURIComponent(type)}/${encodeURIComponent(mediaId)}/repeat`;

/** Starts a completed title again. The logs stay, and the progress starts from zero. */
export async function startAgainFn(type: IMediaDocument['type'], mediaId: string) {
  return (await api.post<MediaStatusAnswer>(repeatPath(type, mediaId))).data;
}

export async function cancelRepeatFn(type: IMediaDocument['type'], mediaId: string) {
  return (await api.delete<MediaStatusAnswer>(repeatPath(type, mediaId))).data;
}

export async function setRepeatCountFn(type: IMediaDocument['type'], mediaId: string, count: number) {
  return (await api.put<MediaStatusAnswer>(repeatPath(type, mediaId), { count })).data;
}

export async function removeMediaFromImmersionListFn(payload: {
  mediaId: string;
  type: IMediaDocument['type'];
  /** When false (default) the logs and their XP are kept, entry is just hidden. */
  deleteLogs?: boolean;
}) {
  const { data } = await api.delete(
    `users/media/${encodeURIComponent(payload.type)}/${encodeURIComponent(
      payload.mediaId
    )}`,
    { params: { deleteLogs: payload.deleteLogs ? 'true' : 'false' } }
  );
  return data as {
    mediaId: string;
    type: IMediaDocument['type'];
    deletedLogs: number;
    hidden: boolean;
    removedStatus: boolean;
  };
}

export async function getWrappedFn(username: string, year?: number, month?: number, language?: string) {
  const { data } = await api.get<IWrappedStats>(`users/${username}/wrapped`, {
    params: { year, month, language },
  });
  return data;
}

/** The big moments of the languages, oldest first. */
export async function getStoryFn(username: string, language?: string) {
  const { data } = await api.get<StoryMoment[]>(`users/${username}/story`, { params: { language } });
  return data;
}

export async function getCardImageFn(url: string): Promise<Blob> {
  const { data } = await api.get<Blob>('media/utils/card-image', {
    params: { url },
    responseType: 'blob',
    timeout: 8000,
  });
  return data;
}

export async function getAverageColorFn(imageUrl?: string) {
  if (!imageUrl) return null;
  try {
    const { data } = await api.get<IAverageColor>(`media/utils/avgcolor`, {
      params: { imageUrl },
      timeout: 7000,
    });
    return data;
  } catch {
    // Color extraction is optional, so failures keep the caller's fallback.
    return null;
  }
}

export async function importLogFileFn(file: FormData) {
  const { data } = await api.post(`logs/logfileimport`, file, {
    headers: {
      'Content-Type': 'multipart/form-data',
    },
  });
  return data;
}

export async function downloadBackupFn() {
  const { data } = await api.get<Blob>('backup', { responseType: 'blob' });
  return data;
}

/** A backup that the server made by itself. */
export interface SavedBackup {
  name: string;
  kind: 'weekly' | 'update' | 'change';
  /** Such as `2026-12-31`. */
  day: string;
  /** The moment of the backup. A weekly one has only the day. */
  at: string | null;
  bytes: number;
}

export async function getSavedBackupsFn() {
  return (await api.get<SavedBackup[]>('backup/saved')).data;
}

export async function restoreSavedBackupFn(name: string) {
  await api.post(`backup/saved/${name}`);
}

export async function deleteSavedBackupFn(name: string) {
  await api.delete(`backup/saved/${name}`);
}

export async function restoreBackupFn(file: File) {
  const form = new FormData();
  form.append('backup', file);
  const { data } = await api.post<{ message: string }>('backup', form, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return data;
}

export async function exportLogsCSVFn() {
  const { data } = await api.get<Blob>(`users/export/csv`, {
    responseType: 'blob',
  });
  return data;
}

export async function exportTitlesCSVFn() {
  return (await api.get<Blob>('users/export/titles', { responseType: 'blob' })).data;
}

interface IDashboardHours {
  currentMonth: {
    totalTime: number;
    readingTime: number;
    listeningTime: number;
  };
  previousMonth: {
    totalTime: number;
    readingTime: number;
    listeningTime: number;
  };
}

export async function getDashboardHoursFn(username: string | undefined, language?: string) {
  if (!username) {
    throw new Error('Username is required to fetch dashboard hours');
  }
  const { data } = await api.get<IDashboardHours>(
    `users/${username}/dashboard`,
    { params: language ? { language } : undefined }
  );
  return data;
}

export async function getRecentLogsFn(username: string | undefined, limit: number) {
  if (!username) {
    throw new Error('Username is required to fetch recent logs');
  }
  const { data } = await api.get<ILog[]>(`users/${username}/recentlogs`, { params: { limit } });
  return data;
}

/** The filters of the statistics. No `type` means all types. */
export interface StatsRequest {
  type?: string[];
  language?: string;
  start?: string;
  end?: string;
  timezone?: string;
  dayStartHour?: number;
  includedTags?: string;
  excludedTags?: string;
  /** Only these titles, such as `vn:v11,anime:7`. */
  titles?: string;
}

/** The answer of `GET /users/:username/releases`. Keep the fields equal to Server/src/releases.rs. */
export interface ReleaseReport {
  /** The titles of one type that came out in one year. */
  years: { year: number; type: string; titles: number; minutes: number }[];
  /** The titles without a known year. */
  without: { titles: number; minutes: number };
}

export async function getReleasesFn(username: string, language?: string) {
  return (await api.get<ReleaseReport>(`users/${username}/releases`, { params: { language } })).data;
}

/** One row for each year. */
export async function getYearsFn(username: string, language?: string): Promise<IYearReport> {
  const { data } = await api.get<IYearReport>(`users/${username}/years`, { params: { language } });
  return data;
}

/** The time of each genre. */
export async function getGenresFn(username: string, params: StatsRequest): Promise<IGenreReport> {
  const { data } = await api.get<IGenreReport>(`users/${username}/genres`, { params });
  return data;
}

/** The time of the studios, the writers, the directors, and the voice actors. */
export async function getMakersFn(username: string, params: StatsRequest): Promise<IMakerReport> {
  const { data } = await api.get<IMakerReport>(`users/${username}/makers`, { params });
  return data;
}

export async function getUserStatsFn(
  username: string | undefined,
  params?: {
    timeRange?: string;
    type?: string | string[];
    language?: string;
    start?: string;
    end?: string;
    timezone?: string;
    dayStartHour?: number;
    includedTags?: string;
    excludedTags?: string;
    titles?: string;
    topMedia?: number;
  }
) {
  if (!username) {
    throw new Error('Username is required to fetch user stats');
  }
  const queryParams = new URLSearchParams();
  if (params?.timeRange) queryParams.append('timeRange', params.timeRange);
  if (params?.type) {
    if (Array.isArray(params.type)) {
      params.type.forEach((entry) => queryParams.append('type', entry));
    } else {
      queryParams.append('type', params.type);
    }
  }
  if (params?.start) queryParams.append('start', params.start);
  if (params?.end) queryParams.append('end', params.end);
  if (params?.topMedia)
    queryParams.append('topMedia', String(params.topMedia));
  if (params?.timezone) queryParams.append('timezone', params.timezone);
  if (params?.dayStartHour !== undefined)
    queryParams.append('dayStartHour', String(params.dayStartHour));
  if (params?.includedTags)
    queryParams.append('includedTags', params.includedTags);
  if (params?.excludedTags)
    queryParams.append('excludedTags', params.excludedTags);
  if (params?.titles) queryParams.append('titles', params.titles);
  if (params?.language) queryParams.append('language', params.language);
  const { data } = await api.get<IUserStats>(`users/${username}/stats`, {
    params: queryParams,
  });
  return data;
}

export async function searchYouTubeVideoFn(url: string) {
  const { data } = await api.get<{
    video: IMediaDocument;
    channel: IMediaDocument;
  }>(`media/youtube/video`, {
    params: { url },
  });
  return data;
}

export interface IPlaylistVideo {
  video: IMediaDocument;
  channel: IMediaDocument;
}

export interface IPlaylistResult {
  playlistTitle: string;
  truncated: boolean;
  videos: IPlaylistVideo[];
}

export async function searchYouTubePlaylistFn(
  url: string
): Promise<IPlaylistResult> {
  const { data } = await api.get<IPlaylistResult>(`media/youtube/playlist`, {
    params: { url },
  });
  return data;
}

export async function getDailyGoalsFn(username: string | undefined) {
  if (!username) return null;
  const { data } = await api.get<IDailyGoalsResponse>(
    `goals/daily/${username}`
  );
  return data;
}

export async function createDailyGoalFn(
  goal: Omit<IDailyGoal, '_id' | 'createdAt' | 'updatedAt'>
) {
  const { data } = await api.post<IDailyGoal>('goals/daily', goal);
  return data;
}

export async function updateDailyGoalFn(
  goalId: string,
  goal: Partial<IDailyGoal>
) {
  const { data } = await api.patch<IDailyGoal>(`goals/daily/${goalId}`, goal);
  return data;
}

export async function deleteDailyGoalFn(goalId: string) {
  const { data } = await api.delete(`goals/daily/${goalId}`);
  return data;
}

// Long-term goals API functions
export async function getLongTermGoalsFn(username: string | undefined) {
  if (!username) return null;
  const { data } = await api.get<ILongTermGoalsResponse>(
    `goals/long-term/${username}`
  );
  return data;
}

export async function createLongTermGoalFn(
  goal: Omit<ILongTermGoal, '_id' | 'createdAt' | 'updatedAt' | 'progress'>
) {
  const { data } = await api.post<ILongTermGoal>('goals/long-term', goal);
  return data;
}

export async function updateLongTermGoalFn(
  goalId: string,
  goal: Partial<ILongTermGoal>
) {
  const { data } = await api.patch<ILongTermGoal>(
    `goals/long-term/${goalId}`,
    goal
  );
  return data;
}

export async function deleteLongTermGoalFn(goalId: string) {
  const { data } = await api.delete(`goals/long-term/${goalId}`);
  return data;
}

export async function getImmersionForecastsFn() {
  const { data } = await api.get<IImmersionForecastsResponse>(
    'goals/forecasts'
  );
  return data;
}

export async function getImmersionForecastTargetAvailabilityFn(
  mediaId: string,
  mediaType: IMediaDocument['type']
) {
  const { data } = await api.get<{
    hasReliableTarget: boolean;
    target: { metric: IImmersionForecast['metric']; total: number } | null;
  }>(
    'goals/forecasts/target-availability',
    { params: { mediaId, mediaType } }
  );
  return data;
}

export async function createImmersionForecastFn(payload: {
  mediaId: string;
  mediaType: IMediaDocument['type'];
  targetDate: string;
  metric?: IImmersionForecast['metric'];
  targetTotal?: number;
}) {
  const { data } = await api.post<IImmersionForecast>(
    'goals/forecasts',
    payload
  );
  return data;
}

export async function previewImmersionForecastFn(payload: {
  mediaId: string;
  mediaType: IMediaDocument['type'];
  targetDate: string;
  metric?: IImmersionForecast['metric'];
  targetTotal?: number;
}) {
  const { data } = await api.post<{
    remaining: number;
    estimatedMinutes: number | null;
    availableMinutes: number;
  }>('goals/forecasts/preview', payload);
  return data;
}

export async function updateImmersionForecastFn(
  forecastId: string,
  payload: {
    targetDate: string;
    metric: IImmersionForecast['metric'];
    targetTotal: number;
  }
) {
  const { data } = await api.patch<IImmersionForecast>(
    `goals/forecasts/${forecastId}`,
    payload
  );
  return data;
}

export async function deleteImmersionForecastFn(forecastId: string) {
  const { data } = await api.delete(`goals/forecasts/${forecastId}`);
  return data;
}

// Media-specific statistics interface
export interface IMediaStats {
  mediaId: string;
  type: string;
  total: {
    logs: number;
    episodes: number;
    characters: number;
    pages: number;
    minutes: number;
    hours: number;
    xp: number;
    firstLogDate: string | null;
    lastLogDate: string | null;
  };
  today: {
    logs: number;
    episodes: number;
    characters: number;
    pages: number;
    minutes: number;
    hours: number;
    xp: number;
  };
  thisWeek: {
    logs: number;
    episodes: number;
    characters: number;
    pages: number;
    minutes: number;
    hours: number;
    xp: number;
  };
  thisMonth: {
    logs: number;
    episodes: number;
    characters: number;
    pages: number;
    minutes: number;
    hours: number;
    xp: number;
  };
}

export async function getUserMediaStatsFn(
  mediaId: string,
  type: string
): Promise<IMediaStats> {
  const { data } = await api.get<IMediaStats>('logs/stats/media', {
    params: { mediaId, type },
  });
  return data;
}

export async function deleteLogsBulkFn(ids: string[]) {
  const { data } = await api.delete<{ deletedCount: number }>('logs/bulk', {
    data: { ids },
  });
  return data;
}

// Tags API
export async function getUserTagsByUsernameFn(
  username: string
): Promise<ITag[]> {
  const { data } = await api.get(`tags/user/${username}`);
  return data;
}

export async function createTagFn(tag: {
  name: string;
  color: string;
}): Promise<ITag> {
  const { data } = await api.post('tags', tag);
  return data;
}

export async function updateTagFn(
  id: string,
  tag: { name?: string; color?: string }
): Promise<ITag> {
  const { data } = await api.patch(`tags/${id}`, tag);
  return data;
}

export async function deleteTagFn(id: string): Promise<{ message: string }> {
  const { data } = await api.delete(`tags/${id}`);
  return data;
}

export async function setImmersionLanguagesFn(languages: string[]): Promise<ILoginResponse> {
  const { data } = await api.put<ILoginResponse>('users/me/immersion-languages', { languages });
  return data;
}

export async function setLanguageColorFn(language: string, color: LanguageColor) {
  type Saved = { languageColors: Partial<Record<string, LanguageColor>> };
  return (await api.patch<Saved>('users/settings/language-colors', { language, color })).data.languageColors;
}

/** Saves the parts of the week in percent. No parts remove the split. */
export async function setWeekSplitFn(parts: Record<string, number>) {
  return (await api.put<{ weekSplit: Record<string, number> }>('users/settings/week-split', { parts })).data.weekSplit;
}

export async function hideRecentMediaFn(
  action: 'add' | 'remove',
  mediaId: string
) {
  const { data } = await api.patch(`users/settings/hidden-media`, {
    action,
    mediaId,
  });
  return data;
}

export async function getHiddenRecentMediaFn() {
  const { data } = await api.get<IHiddenRecentMediaItem[]>(
    'users/settings/hidden-media'
  );
  return data;
}

// API Keys
export interface IApiKey {
  _id: string;
  name: string;
  keyPrefix: string;
  lastUsedAt?: string;
  expiresAt?: string;
  createdAt: string;
}

export interface ICreatedApiKey extends IApiKey {
  key: string; // Raw key, returned only once
}

export async function listApiKeysFn(): Promise<IApiKey[]> {
  const { data } = await api.get<IApiKey[]>('api-keys');
  return data;
}

export async function generateApiKeyFn(payload: {
  name: string;
  expiresAt?: string;
}): Promise<ICreatedApiKey> {
  const { data } = await api.post<ICreatedApiKey>('api-keys', payload);
  return data;
}

export async function deleteApiKeyFn(id: string): Promise<{ message: string }> {
  const { data } = await api.delete<{ message: string }>(`api-keys/${id}`);
  return data;
}

export async function updateProfileLayoutFn(
  layout: ProfileWidgetLayout[]
): Promise<{ message: string; profileLayout: ProfileWidgetLayout[] }> {
  const { data } = await api.patch<{
    message: string;
    profileLayout: ProfileWidgetLayout[];
  }>('users/settings/profile-layout', { layout });
  return data;
}

export async function updateHomeLayoutFn(layout: { id: HomeBlockId; visible: boolean }[]) {
  await api.patch('users/settings/home-layout', { layout });
}

export interface IFavoriteInput {
  mediaId: string;
  mediaType: MediaListMediaType;
  note?: string;
  order: number;
}

export async function updateFavoritesFn(
  favorites: IFavoriteInput[]
): Promise<{ favorites: IFavoriteEntry[] }> {
  const { data } = await api.patch<{ favorites: IFavoriteEntry[] }>(
    'users/favorites',
    { favorites }
  );
  return data;
}

export async function getCustomizationFn(): Promise<ICustomizationOptionsResponse> {
  const { data } = await api.get<ICustomizationOptionsResponse>(
    'users/me/customization'
  );
  return data;
}

export async function updateCustomizationFn(
  patch: IUserCustomization
): Promise<{ customization: IUserCustomization }> {
  const { data } = await api.patch<{ customization: IUserCustomization }>(
    'users/me/customization',
    patch
  );
  return data;
}

export async function getGanttDataFn(
  username: string,
  params?: { type?: string; timezone?: string; start?: string; end?: string; language?: string; titles?: string }
): Promise<IGanttMediaItem[]> {
  const { data } = await api.get<IGanttMediaItem[]>(`users/${username}/gantt`, {
    params,
  });
  return data;
}

// ─── Achievement API ──────────────────────────────────────────────────────────

export async function getMyAchievementsFn(): Promise<IAchievement[]> {
  const { data } = await api.get<IAchievement[]>('achievements/me');
  return data;
}

export async function getUserAchievementsFn(
  username: string
): Promise<IAchievement[]> {
  const { data } = await api.get<IAchievement[]>(
    `achievements/user/${username}`
  );
  return data;
}

export async function getPendingAchievementsFn(): Promise<
  IPendingAchievement[]
> {
  const { data } = await api.get<IPendingAchievement[]>(
    'achievements/me/pending'
  );
  return data;
}

export async function getUserAchievementActivityFn(
  username: string,
  limit = 10
): Promise<IPendingAchievement[]> {
  const { data } = await api.get<IPendingAchievement[]>(
    `achievements/user/${username}/recent`,
    { params: { limit } }
  );
  return data;
}

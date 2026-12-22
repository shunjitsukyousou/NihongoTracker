import type {
  AddedAttempt,
  AddedSection,
  AttemptChange,
  DeletedLogs,
  ExerciseChange,
  LogChange,
  LogsChange,
  NewAttempt,
  ResourceChange,
  SectionChange,
  SettingsChange,
  StemExercise,
  StemExerciseDetail,
  StemLog,
  StemLogPage,
  StemResource,
  StemResourceDetail,
  StemReviews,
  StemSettings,
  StemStats,
  StemTopic,
  StemTopicDetail,
  TopicChange,
  UpdatedLogs,
} from '../stem/types';
import { isOfflineMutationError, queueOfflineMutation } from '../offline/offlineQueue';
import { discardWaiting, withoutNextXp, withoutWaiting, type WaitingReview } from '../stem/waitingReviews';
import { discardRejected, withWaitingChanges, type WaitingExercise } from '../stem/waitingExercises';
import { newOperationId } from '../utils/operationId';
import { withWaitingLogs, withWaitingNumbers, withWaitingStudy, type WaitingLog } from '../stem/waitingLogs';
import { isNativeApp } from '../utils/nativeRuntime';
import api from './axiosConfig';

/** The fields of a change, with the ones that a new record needs. */
type New<Change, Needed extends keyof Change> = Change &
  Required<Pick<Change, Needed>>;

export interface StemLogFilter {
  resource?: string;
  section?: string;
  topic?: string;
  /** The first moment of the range. */
  from?: string;
  /** The first moment after the range. */
  to?: string;
  /** Words that a log must have in its note, resource, sections, or topics. */
  search?: string;
  page?: number;
  limit?: number;
}

export interface StemExerciseFilter {
  resource?: string;
  /** A section, or `none` for the exercises of a resource that are in no section. */
  section?: string;
  topic?: string;
}

/** The same key for a repeated save gives the same record. */
const saveOnce = (key?: string) =>
  key ? { headers: { 'Idempotency-Key': key } } : undefined;

// Topics

export async function getStemTopicsFn() {
  return (await api.get<StemTopic[]>('stem/topics')).data;
}

export async function getStemTopicFn(id: string) {
  return (await api.get<StemTopicDetail>(`stem/topics/${id}`)).data;
}

/** Puts siblings in a new order: all subjects, or all topics below one parent. */
export async function orderStemTopicsFn(topics: string[]) {
  return (await api.put<StemTopic[]>('stem/topics/order', { topics })).data;
}

export async function addStemTopicFn(topic: New<TopicChange, 'name'>) {
  return (await api.post<StemTopic>('stem/topics', topic)).data;
}

export async function updateStemTopicFn(id: string, change: TopicChange) {
  return (await api.patch<StemTopic>(`stem/topics/${id}`, change)).data;
}

export async function deleteStemTopicFn(id: string) {
  await api.delete(`stem/topics/${id}`);
}

/** Joins a topic with another one, and returns the one that stays. */
export async function mergeStemTopicFn(id: string, into: string) {
  return (await api.post<StemTopic>(`stem/topics/${id}/merge`, { into })).data;
}

// Resources and sections

export async function getStemResourcesFn() {
  return withWaitingNumbers((await api.get<StemResource[]>('stem/resources')).data);
}

export async function getStemResourceFn(id: string) {
  return withWaitingStudy((await api.get<StemResourceDetail>(`stem/resources/${id}`)).data);
}

export async function addStemResourceFn(
  resource: New<ResourceChange, 'kind' | 'title' | 'level'>
) {
  return (await api.post<StemResourceDetail>('stem/resources', resource)).data;
}

export async function updateStemResourceFn(id: string, change: ResourceChange) {
  return (await api.patch<StemResourceDetail>(`stem/resources/${id}`, change))
    .data;
}

export async function deleteStemResourceFn(id: string) {
  await api.delete(`stem/resources/${id}`);
}

export async function addStemSectionFn(
  resourceId: string,
  section: New<SectionChange, 'name'>
) {
  return (
    await api.post<AddedSection>(`stem/resources/${resourceId}/sections`, section)
  ).data;
}

/** Adds one section for each line. An indented line is a section of the chapter above it. */
export async function addStemSectionsFn(resourceId: string, text: string) {
  return (
    await api.post<StemResourceDetail>(
      `stem/resources/${resourceId}/sections/bulk`,
      { text }
    )
  ).data;
}

/** Puts the sections in a new order. `sections` must have the IDs of all of them. */
export async function orderStemSectionsFn(
  resourceId: string,
  sections: string[]
) {
  return (
    await api.put<StemResourceDetail>(
      `stem/resources/${resourceId}/sections/order`,
      { sections }
    )
  ).data;
}

export async function updateStemSectionFn(id: string, change: SectionChange) {
  return (await api.patch<StemResourceDetail>(`stem/sections/${id}`, change))
    .data;
}

export async function deleteStemSectionFn(id: string) {
  return (await api.delete<StemResourceDetail>(`stem/sections/${id}`)).data;
}

// Logs

export async function getStemLogsFn(params: StemLogFilter = {}) {
  try {
    const { data } = await api.get<StemLogPage>('stem/logs', { params });
    return isNativeApp() ? await withWaitingLogs(data, params) : data;
  } catch (error) {
    if (!isOfflineMutationError(error) || (params.page ?? 1) !== 1) throw error;
    // The phone shows its waiting logs also when it has no saved copy of this list.
    const waiting = await withWaitingLogs({ logs: [], total: 0 }, params);
    if (!waiting.total) throw error;
    return waiting;
  }
}

export async function getStemLogFn(id: string) {
  return (await api.get<StemLog>(`stem/logs/${id}`)).data;
}

/**
 * On the phone, `waiting` goes to the outbox first, so the log stays when the computer does not answer.
 * `isEdit` replaces a log that waits, and fails when the computer can already have it.
 */
export async function addStemLogFn(log: LogChange, key?: string, waiting?: WaitingLog, isEdit = false) {
  if (isNativeApp() && key && waiting)
    return queueOfflineMutation<StemLog>('stemLog', { ...waiting }, () => waiting.view, key, isEdit);
  return (await api.post<StemLog>('stem/logs', log, saveOnce(key))).data;
}

export async function updateStemLogFn(id: string, change: LogChange) {
  return (await api.patch<StemLog>(`stem/logs/${id}`, change)).data;
}

export async function deleteStemLogFn(id: string) {
  await api.delete(`stem/logs/${id}`);
}

export async function updateStemLogsFn(ids: string[], updates: LogsChange) {
  return (await api.patch<UpdatedLogs>('stem/logs/bulk', { ids, updates })).data;
}

export async function deleteStemLogsFn(ids: string[]) {
  return (await api.delete<DeletedLogs>('stem/logs/bulk', { data: { ids } })).data;
}

// Exercises and attempts

export async function getStemExercisesFn(params: StemExerciseFilter = {}) {
  const { data } = await api.get<StemExercise[]>('stem/exercises', { params });
  return withoutNextXp(await withWaitingChanges(data));
}

export async function getStemExerciseFn(id: string) {
  const { data } = await api.get<StemExerciseDetail>(`stem/exercises/${id}`);
  return (await withWaitingChanges([data]))[0];
}

/** Another place gives the exercise another ID, so read `_id` of the answer. */
export async function updateStemExerciseFn(id: string, change: ExerciseChange) {
  return (await api.patch<StemExerciseDetail>(`stem/exercises/${id}`, change))
    .data;
}

/** Changes the note, or retires the exercise. On the phone, it also works without the computer. */
export async function changeExerciseFn(waiting: WaitingExercise): Promise<void> {
  const { exerciseId, change } = waiting;
  if (!isNativeApp()) {
    await updateStemExerciseFn(exerciseId, change);
    return;
  }
  const id = newOperationId();
  try {
    await queueOfflineMutation<unknown>('stemExercise', { ...waiting }, () => undefined, id);
  } catch (error) {
    await discardRejected(id);
    throw error;
  }
}

export async function deleteStemExerciseFn(id: string) {
  await api.delete(`stem/exercises/${id}`);
}

/** The reviews of today and of the coming days, which the phone keeps. */
export async function getStemReviewsFn() {
  const { data } = await api.get<StemReviews>('stem/reviews', { params: { days: 7 } });
  return isNativeApp() ? withoutWaiting(data) : data;
}

export interface StemStatsFilter {
  /** The first and the last day, such as `2026-12-31`. */
  from?: string;
  to?: string;
  topic?: string;
  resource?: string;
  kind?: string;
}

export async function getStemStatsFn(params: StemStatsFilter) {
  return (await api.get<StemStats>('stem/stats', { params })).data;
}

export async function getStemSettingsFn() {
  return (await api.get<StemSettings>('stem/settings')).data;
}

export async function updateStemSettingsFn(change: SettingsChange) {
  return (await api.patch<StemSettings>('stem/settings', change)).data;
}

/** The new try, with its XP. The XP is null while the answer waits on the phone. */
export interface SavedReview {
  attemptId: string;
  xp: number | null;
}

/** Saves an answer of the review screen. */
export async function answerReviewFn({ exerciseId, attempt, name }: WaitingReview): Promise<SavedReview> {
  const key = newOperationId();
  if (isNativeApp()) {
    const saved = await queueOfflineMutation<AddedAttempt | { attemptId: string }>(
      'stemAttempt',
      { exerciseId, attempt, name },
      () => ({ attemptId: `offline-${key}` }),
      key,
    );
    return savedReview(saved);
  }
  return savedReview(await addStemAttemptFn(exerciseId, attempt, key));
}

function savedReview(saved: AddedAttempt | { attemptId: string }): SavedReview {
  const { attemptId } = saved;
  const own = 'attempts' in saved && saved.attempts.find((attempt) => attempt._id === attemptId);
  return { attemptId, xp: own ? own.xp : null };
}

/** Takes an answer back. The computer can have a waiting answer by now, so it can need its real ID. */
export async function undoReviewFn(answer: { exerciseId: string; attemptId: string; date: string }) {
  const { exerciseId, attemptId, date } = answer;
  if (!attemptId.startsWith('offline-')) return deleteStemAttemptFn(attemptId);
  if (await discardWaiting(attemptId.slice('offline-'.length))) return undefined;
  const { attempts } = await getStemExerciseFn(exerciseId);
  const saved = attempts.find((attempt) => attempt.origin === 'review' && attempt.date === date);
  if (!saved) throw new Error('This answer is on its way to your computer. Try again when it has arrived.');
  return deleteStemAttemptFn(saved._id);
}

export async function addStemAttemptFn(
  exerciseId: string,
  attempt: NewAttempt,
  key?: string
) {
  return (
    await api.post<AddedAttempt>(
      `stem/exercises/${exerciseId}/attempts`,
      attempt,
      saveOnce(key)
    )
  ).data;
}

export async function updateStemAttemptFn(id: string, change: AttemptChange) {
  return (await api.patch<StemExerciseDetail>(`stem/attempts/${id}`, change))
    .data;
}

export async function deleteStemAttemptFn(id: string) {
  await api.delete(`stem/attempts/${id}`);
}

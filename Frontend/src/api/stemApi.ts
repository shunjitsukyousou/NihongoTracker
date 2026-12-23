import { isAxiosError } from 'axios';
import type { StemSection } from '../stem/types';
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
import { addToTopics, waitingSteps } from '../stem/waitingChanges';
import { buildTopicTree } from '../stem/topicTree';
import { saveRecord } from '../stem/saveRecord';
import {
  applyToResources, applyToTopics, changedFields, checkTopic, checkTopicDelete, countedRecords, countLines, createdResource, isCreated,
  newRecordId, type Waiting,
} from '../stem/waitingRecords';
import { withAbove, withWaitingLogs, withWaitingNumbers, withWaitingStudy, type WaitingLog } from '../stem/waitingLogs';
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

const nothing = async () => undefined;

function findRecord<T extends { _id: string }>(records: T[], id: string): T {
  const found = records.find((record) => record._id === id);
  if (!found) throw new Error('This record is not on this phone.');
  return found;
}

/**
 * Reads an answer of the server. The computer does not know a record that waits on the phone, so
 * `create` gives the answer for it. Without an ID, any new record is enough, because it is a list.
 */
async function orCreated<T>(read: () => Promise<T>, create: () => Promise<T | null>, id?: string): Promise<T> {
  try {
    return await read();
  } catch (error) {
    const records = isNativeApp() ? await countedRecords() : [];
    const hasNew = id === undefined ? records.some(({ record }) => record.action === 'create') : await isCreated(id);
    const isUnknown = isOfflineMutationError(error) || (isAxiosError(error) && error.response?.status === 404);
    const created = hasNew && isUnknown ? await create() : null;
    if (!created) throw error;
    return created;
  }
}

// Topics

export async function getStemTopicsFn() {
  const topics = await orCreated(async () => (await api.get<StemTopic[]>('stem/topics')).data, async () => []);
  const after = applyToTopics(topics, await countedRecords());
  const steps = await waitingSteps();
  return steps.length ? addToTopics(after, steps, buildTopicTree(after)) : after;
}

/** A topic that the phone never opened, from the lists that it has. */
async function listedTopic(id: string): Promise<StemTopicDetail> {
  const resources = await getStemResourcesFn().catch(() => []);
  return {
    ...findRecord(await getStemTopicsFn(), id),
    // The list does not have the sections of a resource, so it names the whole resource.
    resources: resources.filter(({ allTopics }) => allTopics.includes(id)).map((resource) => ({ resource, whole: true, sections: [] })),
  };
}

export async function getStemTopicFn(id: string): Promise<StemTopicDetail> {
  let detail: StemTopicDetail;
  try {
    detail = (await api.get<StemTopicDetail>(`stem/topics/${id}`)).data;
  } catch (error) {
    if (!isOfflineMutationError(error) && !(await isCreated(id))) throw error;
    const listed = await listedTopic(id).catch(() => null);
    if (!listed) throw error;
    return listed;
  }
  const records = await countedRecords();
  if (!records.length && !(await waitingSteps()).length) return detail;
  const known = (await getStemTopicsFn()).find((topic) => topic._id === id);
  const resources = detail.resources.flatMap((entry) => applyToResources([entry.resource], records)
    .filter(({ _id }) => _id === entry.resource._id)
    .map((resource) => ({ ...entry, resource })));
  return { ...detail, ...known, resources };
}

/** Puts siblings in a new order: all subjects, or all topics below one parent. */
export async function orderStemTopicsFn(topics: string[]) {
  return (await api.put<StemTopic[]>('stem/topics/order', { topics })).data;
}

export async function addStemTopicFn(topic: New<TopicChange, 'name'>) {
  if (isNativeApp()) {
    checkTopic(await getStemTopicsFn().catch(() => []), { name: topic.name, parents: topic.parents ?? [] });
    const id = newRecordId();
    return saveRecord<StemTopic>({ kind: 'topic', action: 'create', id, name: topic.name.trim(), body: topic }, async () =>
      findRecord(await getStemTopicsFn(), id));
  }
  return (await api.post<StemTopic>('stem/topics', topic)).data;
}

export async function updateStemTopicFn(topic: StemTopic, change: TopicChange) {
  const id = topic._id;
  if (isNativeApp()) {
    const body = changedFields(topic, change);
    if (!Object.keys(body).length) return topic;
    const after = { ...topic, ...body };
    checkTopic(await getStemTopicsFn().catch(() => []), after);
    return saveRecord<StemTopic>({ kind: 'topic', action: 'change', id, name: after.name.trim(), body }, async () =>
      findRecord(await getStemTopicsFn(), id));
  }
  return (await api.patch<StemTopic>(`stem/topics/${id}`, change)).data;
}

export async function deleteStemTopicFn(topic: StemTopic) {
  if (!isNativeApp()) {
    await api.delete(`stem/topics/${topic._id}`);
    return;
  }
  checkTopicDelete(await getStemTopicsFn().catch(() => []), topic);
  await saveRecord<unknown>({ kind: 'topic', action: 'delete', id: topic._id, name: topic.name }, nothing);
}

/** Joins a topic with another one, and returns the one that stays. */
export async function mergeStemTopicFn(id: string, into: string) {
  return (await api.post<StemTopic>(`stem/topics/${id}/merge`, { into })).data;
}

// Resources and sections

export async function getStemResourcesFn() {
  const resources = await orCreated(async () => (await api.get<StemResource[]>('stem/resources')).data, async () => []);
  const records = await countedRecords();
  const after = applyToResources(resources, records);
  if (!records.some(({ record }) => record.kind === 'resource')) return withWaitingNumbers(after);
  // The filter of the list also finds a resource by a topic above its own ones.
  const tree = buildTopicTree(await getStemTopicsFn().catch(() => []));
  return withWaitingNumbers(after.map((resource) =>
    resource.offlineStatus ? { ...resource, allTopics: [...new Set([...resource.allTopics, ...withAbove(tree, resource.topics)])] } : resource));
}

export async function getStemResourceFn(id: string): Promise<Waiting<StemResourceDetail>> {
  const resource = await orCreated(
    async () => (await api.get<StemResourceDetail>(`stem/resources/${id}`)).data,
    async () => createdResource(id, await countedRecords()),
    id,
  );
  return withWaitingStudy(resource);
}

export async function addStemResourceFn(
  resource: New<ResourceChange, 'kind' | 'title' | 'level'>
) {
  if (isNativeApp()) {
    const id = newRecordId();
    return saveRecord<StemResourceDetail>({ kind: 'resource', action: 'create', id, name: resource.title.trim(), body: resource }, () =>
      getStemResourceFn(id));
  }
  return (await api.post<StemResourceDetail>('stem/resources', resource)).data;
}

/** Sends only the fields that differ from `resource`. */
export async function updateStemResourceFn(resource: StemResource, change: ResourceChange) {
  const id = resource._id;
  const body = changedFields(resource, change);
  if (!isNativeApp()) return (await api.patch<StemResourceDetail>(`stem/resources/${id}`, body)).data;
  if (!Object.keys(body).length) return getStemResourceFn(id);
  const name = (body.title ?? resource.title).trim();
  return saveRecord<StemResourceDetail>({ kind: 'resource', action: 'change', id, name, body }, () => getStemResourceFn(id));
}

export async function deleteStemResourceFn(resource: StemResource) {
  if (!isNativeApp()) await api.delete(`stem/resources/${resource._id}`);
  else await saveRecord<unknown>({ kind: 'resource', action: 'delete', id: resource._id, name: resource.title }, nothing);
}

export async function addStemSectionFn(
  resourceId: string,
  section: New<SectionChange, 'name'>
): Promise<StemResourceDetail> {
  if (isNativeApp())
    return saveRecord<StemResourceDetail>(
      { kind: 'section', action: 'create', id: newRecordId(), resourceId, name: section.name.trim(), body: section },
      () => getStemResourceFn(resourceId),
    );
  return (
    await api.post<AddedSection>(`stem/resources/${resourceId}/sections`, section)
  ).data;
}

/** Adds one section for each line. An indented line is a section of the chapter above it. */
export async function addStemSectionsFn(resourceId: string, text: string) {
  if (isNativeApp()) {
    const ids = Array.from({ length: countLines(text) }, newRecordId);
    return saveRecord<StemResourceDetail>(
      { kind: 'section', action: 'createAll', id: ids[0], resourceId, name: 'Table of contents', body: { text, ids } },
      () => getStemResourceFn(resourceId),
    );
  }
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

/** Sends only the fields that differ from `section`. */
export async function updateStemSectionFn(section: StemSection, change: SectionChange) {
  const { _id: id, resourceId } = section;
  const body = changedFields(section, change);
  if (!isNativeApp()) return (await api.patch<StemResourceDetail>(`stem/sections/${id}`, body)).data;
  if (!Object.keys(body).length) return getStemResourceFn(resourceId);
  const name = (body.name ?? section.name).trim();
  return saveRecord<StemResourceDetail>({ kind: 'section', action: 'change', id, name, body }, () => getStemResourceFn(resourceId));
}

export async function deleteStemSectionFn(section: StemSection) {
  const { _id: id, name, resourceId } = section;
  if (!isNativeApp()) return (await api.delete<StemResourceDetail>(`stem/sections/${id}`)).data;
  return saveRecord<StemResourceDetail>({ kind: 'section', action: 'delete', id, name }, () => getStemResourceFn(resourceId));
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
    if (!waiting.total && !(await isCreated(params.resource)) && !(await isCreated(params.topic))) throw error;
    return waiting;
  }
}

/** The lists on the phone have the whole log, so it also opens without the computer. */
async function findListedLog(id: string): Promise<StemLog | undefined> {
  const { default: queryClient } = await import('../queryClient');
  type Lists = Partial<StemLogPage & { pages: StemLogPage[] }>;
  const lists = queryClient.getQueriesData<Lists>({ queryKey: ['stem'] }).map(([, data]) => data);
  const logs = lists.flatMap((data) => [...(data?.logs ?? []), ...(data?.pages ?? []).flatMap((page) => page?.logs ?? [])]);
  return logs.find((log) => log._id === id);
}

export async function getStemLogFn(id: string) {
  const waiting = (await countedRecords()).filter(({ record }) => record.id === id).pop()?.record;
  if (waiting?.kind === 'log' && waiting.action === 'change') return waiting.view;
  try {
    return (await api.get<StemLog>(`stem/logs/${id}`)).data;
  } catch (error) {
    const listed = isOfflineMutationError(error) ? await findListedLog(id) : undefined;
    if (!listed) throw error;
    return listed;
  }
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

/** `view` is the log after the change. The phone shows it until the computer has the change. */
export async function updateStemLogFn(before: StemLog, change: LogChange, name: string, view: StemLog): Promise<Waiting<StemLog>> {
  const id = before._id;
  if (!isNativeApp()) return (await api.patch<StemLog>(`stem/logs/${id}`, change)).data;
  return saveRecord<Waiting<StemLog>>({ kind: 'log', action: 'change', id, name, body: change, view, before }, async () => ({
    ...view, offlineStatus: 'pending',
  }));
}

export async function deleteStemLogFn({ log, name }: { log: StemLog; name: string }) {
  const id = log._id;
  if (!isNativeApp()) await api.delete(`stem/logs/${id}`);
  else await saveRecord<unknown>({ kind: 'log', action: 'delete', id, name, before: log }, nothing);
}

export async function updateStemLogsFn(ids: string[], updates: LogsChange) {
  return (await api.patch<UpdatedLogs>('stem/logs/bulk', { ids, updates })).data;
}

export async function deleteStemLogsFn(ids: string[]) {
  return (await api.delete<DeletedLogs>('stem/logs/bulk', { data: { ids } })).data;
}

// Exercises and attempts

export async function getStemExercisesFn(params: StemExerciseFilter = {}) {
  const created = params.resource ?? params.topic ?? '';
  const data = await orCreated(async () => (await api.get<StemExercise[]>('stem/exercises', { params })).data, async () => [], created);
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

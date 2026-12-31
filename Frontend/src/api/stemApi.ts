import { checkRewards } from '../utils/checkRewards';
import type { StemSection } from '../stem/types';
import type {
  AddedAttempt,
  AddedSection,
  AttemptChange,
  CardChange,
  DeletedLogs,
  ExerciseChange,
  ExercisePlace,
  FirstAttempt,
  GoalChange,
  HourStats,
  LogChange,
  LogsChange,
  NewAttempt,
  PhotoKind,
  PracticeList,
  PracticeSource,
  SectionMatch,
  ResourceChange,
  SectionChange,
  SettingsChange,
  StemCard,
  StemExercise,
  StemExerciseDetail,
  StemGoal,
  StemLog,
  StemLogPage,
  StemResource,
  StemResourceDetail,
  StemReviews,
  StemSettings,
  InsightMonth,
  StemStats,
  StemWrapped,
  NextSkills,
  SkillChange,
  StemSkill,
  StemTopic,
  StemTopicDetail,
  TopicChange,
  UpdatedLogs,
  WrongCause,
} from '../stem/types';
import { newOperationId } from '../utils/operationId';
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
  /** Only the exercises with a wrong try. */
  wrong?: boolean;
  /** The reason of a wrong try, or `none` for one without a reason. */
  cause?: WrongCause | 'none';
}

export interface PracticeFilter {
  topics: string[];
  count: number;
  /** Without it, the practice has both kinds. */
  source?: PracticeSource;
}

/** The same key for a repeated save gives the same record. */
const saveOnce = (key?: string) =>
  key ? { headers: { 'Idempotency-Key': key } } : undefined;

/** The fields of `change` that differ from `record`. */
function changedFields<Change extends object>(record: object, change: Change): Partial<Change> {
  const before = record as Record<string, unknown>;
  const isOther = ([field, value]: [string, unknown]) =>
    value !== undefined && JSON.stringify(value ?? null) !== JSON.stringify(before[field] ?? null);
  return Object.fromEntries(Object.entries(change).filter(isOther)) as Partial<Change>;
}

// Topics

export async function getStemTopicsFn() {
  return (await api.get<StemTopic[]>('stem/topics')).data;
}

export async function getStemTopicFn(id: string) {
  return (await api.get<StemTopicDetail>(`stem/topics/${id}`)).data;
}

/** The notes of the owner by the IDs of their topics. */
export async function getTopicNotesFn() {
  return (await api.get<Record<string, string>>('stem/notes')).data;
}

/** Replaces the note of a topic. An empty text removes it. */
export async function setTopicNoteFn(id: string, text: string) {
  return (await api.put<Record<string, string>>(`stem/topics/${id}/note`, { text })).data;
}

/** Puts siblings in a new order: all subjects, or all topics below one parent. */
export async function orderStemTopicsFn(topics: string[]) {
  return (await api.put<StemTopic[]>('stem/topics/order', { topics })).data;
}

export async function addStemTopicFn(topic: New<TopicChange, 'name'>) {
  return (await api.post<StemTopic>('stem/topics', topic)).data;
}

export async function updateStemTopicFn(topic: StemTopic, change: TopicChange) {
  const id = topic._id;
  return (await api.patch<StemTopic>(`stem/topics/${id}`, change)).data;
}

export async function deleteStemTopicFn(topic: StemTopic) {
  await api.delete(`stem/topics/${topic._id}`);
  return;
}

/** Joins a topic with another one, and returns the one that stays. */
export async function mergeStemTopicFn(id: string, into: string) {
  return (await api.post<StemTopic>(`stem/topics/${id}/merge`, { into })).data;
}

// Skills

export async function getStemSkillsFn() {
  return (await api.get<StemSkill[]>('stem/skills')).data;
}

/** Returns all skills, because a mark also counts for the skills below it. */
export async function updateStemSkillFn(id: string, change: SkillChange) {
  return (await api.patch<StemSkill[]>(`stem/skills/${id}`, change)).data;
}

export async function getNextSkillsFn() {
  return (await api.get<NextSkills>('stem/skills/next')).data;
}

export async function setStemTargetFn(id: string, isTarget: boolean) {
  const path = `stem/targets/${id}`;
  return (await (isTarget ? api.put<NextSkills>(path) : api.delete<NextSkills>(path))).data;
}

/** Changes the targets from one list to another one. */
export async function setStemTargetsFn(before: string[], wanted: string[]) {
  for (const id of wanted.filter((id) => !before.includes(id))) await setStemTargetFn(id, true);
  for (const id of before.filter((id) => !wanted.includes(id))) await setStemTargetFn(id, false);
  return getNextSkillsFn();
}

// Resources and sections

export async function getStemResourcesFn() {
  return (await api.get<StemResource[]>('stem/resources')).data;
}

export async function getStemResourceFn(id: string) {
  return (await api.get<StemResourceDetail>(`stem/resources/${id}`)).data;
}

export async function addStemResourceFn(
  resource: New<ResourceChange, 'kind' | 'title' | 'level'>
) {
  return (await api.post<StemResourceDetail>('stem/resources', resource)).data;
}

/** Sends only the fields that differ from `resource`. */
export async function updateStemResourceFn(resource: StemResource, change: ResourceChange) {
  const id = resource._id;
  const body = changedFields(resource, change);
  return (await api.patch<StemResourceDetail>(`stem/resources/${id}`, body)).data;
}

export async function deleteStemResourceFn(resource: StemResource) {
  await api.delete(`stem/resources/${resource._id}`);
}

export async function addStemSectionFn(
  resourceId: string,
  section: New<SectionChange, 'name'>
): Promise<StemResourceDetail> {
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

/** The suggested topics of the sections without a skill. */
export async function getSectionMatchesFn(resourceId: string) {
  return (await api.get<SectionMatch[]>(`stem/resources/${resourceId}/matches`)).data;
}

export async function saveSectionMatchesFn(resourceId: string, sections: SectionMatch[]) {
  return (await api.put<StemResourceDetail>(`stem/resources/${resourceId}/matches`, { sections })).data;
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
  const { _id: id } = section;
  const body = changedFields(section, change);
  return (await api.patch<StemResourceDetail>(`stem/sections/${id}`, body)).data;
}

export async function deleteStemSectionFn(section: StemSection) {
  return (await api.delete<StemResourceDetail>(`stem/sections/${section._id}`)).data;
}

// Logs

export async function getStemLogsFn(params: StemLogFilter = {}) {
  return (await api.get<StemLogPage>('stem/logs', { params })).data;
}

export async function getStemLogFn(id: string) {
  return (await api.get<StemLog>(`stem/logs/${id}`)).data;
}

export async function addStemLogFn(log: LogChange, key?: string) {
  const { data } = await api.post<StemLog>('stem/logs', log, saveOnce(key));
  checkRewards();
  return data;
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
  return (await api.get<StemExercise[]>('stem/exercises', { params })).data;
}

export async function getStemExerciseFn(id: string) {
  return (await api.get<StemExerciseDetail>(`stem/exercises/${id}`)).data;
}

/** Another place gives the exercise another ID, so read `_id` of the answer. */
export async function updateStemExerciseFn(id: string, change: ExerciseChange) {
  return (await api.patch<StemExerciseDetail>(`stem/exercises/${id}`, change))
    .data;
}

export async function deleteStemExerciseFn(id: string) {
  await api.delete(`stem/exercises/${id}`);
}

/** Adds a photo that `shrinkPhoto` made. */
export async function addStemPhotoFn(exerciseId: string, kind: PhotoKind, file: Blob, key: string) {
  const { data } = await api.post<StemExerciseDetail>(`stem/exercises/${exerciseId}/photos`, file, {
    params: { kind },
    headers: { 'Content-Type': file.type, 'Idempotency-Key': key },
  });
  return data;
}

export async function deleteStemPhotoFn(id: string) {
  await api.delete(`stem/photos/${id}`);
}

/** The reviews of today and of the coming days. */
export async function getStemReviewsFn() {
  const { data } = await api.get<StemReviews>('stem/reviews', { params: { days: 7 } });
  return data;
}

export async function getPracticeFn({ topics, ...params }: PracticeFilter) {
  return (await api.get<PracticeList>('stem/practice', { params: { ...params, topics: topics.join(',') } })).data;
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

/** The tries in each hour of the day. */
export async function getStemHoursFn(params: StemStatsFilter) {
  return (await api.get<HourStats[]>('stem/stats/hours', { params })).data;
}

/** The CSV file of the logs, or of all tries of the exercises. */
export async function exportStemFn(file: 'logs' | 'tries' | 'resources') {
  return (await api.get<Blob>(`stem/export/${file}`, { responseType: 'blob' })).data;
}

/** The last twelve months. */
export async function getStemInsightsFn() {
  return (await api.get<InsightMonth[]>('stem/insights')).data;
}

export async function getStemWrappedFn(year?: number, month?: number) {
  return (await api.get<StemWrapped>('stem/wrapped', { params: { year, month } })).data;
}

export async function getStemSettingsFn() {
  return (await api.get<StemSettings>('stem/settings')).data;
}

export async function updateStemSettingsFn(change: SettingsChange) {
  return (await api.patch<StemSettings>('stem/settings', change)).data;
}

/** The new try, with its XP. */
export interface SavedReview {
  attemptId: string;
  xp: number;
}

/** Saves an answer of the review screen. */
export async function answerReviewFn(exerciseId: string, attempt: NewAttempt): Promise<SavedReview> {
  return savedReview(await addStemAttemptFn(exerciseId, attempt, newOperationId()));
}

/** Saves the first answer to an exercise that a practice offered. */
export async function answerFirstFn({ resourceId, sectionId, number }: ExercisePlace, attempt: NewAttempt): Promise<SavedReview> {
  const first: FirstAttempt = { where: { resourceId, sectionId, number }, ...attempt };
  return savedReview((await api.post<AddedAttempt>('stem/exercises', first, saveOnce(newOperationId()))).data);
}

function savedReview({ attemptId, attempts }: AddedAttempt): SavedReview {
  return { attemptId, xp: attempts.find((other) => other._id === attemptId)?.xp ?? 0 };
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

// Formula cards. The tries and the delete are the ones of an exercise.

/** The cards of a topic with the topics below it, or all cards. */
export async function getStemCardsFn(topic?: string) {
  return (await api.get<StemCard[]>('stem/cards', { params: { topic } })).data;
}

export async function addStemCardFn(card: CardChange, key: string) {
  return (await api.post<StemCard>('stem/cards', card, saveOnce(key))).data;
}

export async function updateStemCardFn(id: string, change: CardChange) {
  return (await api.patch<StemCard>(`stem/cards/${id}`, change)).data;
}

// Goals

export async function getStemGoalsFn() {
  return (await api.get<StemGoal[]>('stem/goals')).data;
}

export async function addStemGoalFn(goal: GoalChange) {
  return (await api.post<StemGoal>('stem/goals', goal)).data;
}

export async function updateStemGoalFn(id: string, change: GoalChange) {
  return (await api.patch<StemGoal>(`stem/goals/${id}`, change)).data;
}

export async function deleteStemGoalFn(id: string) {
  await api.delete(`stem/goals/${id}`);
}

import { isNativeApp } from '../utils/nativeRuntime';
import { useUserDataStore } from '../store/userData';
import { getOfflineOperations, type OfflineOperation } from '../offline/offlineStore';
import { addTried, signedLogs, waitingSteps, type LogStep } from './waitingChanges';
import { chapterStatus } from './sectionStatus';
import { applyToLogs, applyToResource, countedOperations, countedRecords, type WaitingRecord } from './waitingRecords';
import type { StemLogFilter } from '../api/stemApi';
import type { FormData, LogForm, RowView } from './logForm';
import { foldName, type TopicTree } from './topicTree';
import type {
  LogChange, SectionStatus, StemExercise, StemLog, StemLogPage, StemResource, StemResourceDetail, StemSection,
} from './types';

/**
 * STEM logs that wait on the phone for the computer. The outbox keeps the request, the log as the
 * lists show it, and the form, so the user can change the log before the computer has it.
 */
export interface WaitingLog {
  log: LogChange;
  view: StemLog;
  /** All names of the log, for a search on the phone. */
  words: string;
  form: LogForm;
}

export type ListedLog = StemLog & { offlineStatus?: OfflineOperation['status'] };

const PREFIX = 'offline-';
export const isWaitingId = (id: string | undefined) => Boolean(id?.startsWith(PREFIX));

/** The log as the server would answer it. The tries get their IDs when the computer has the log. */
export function waitingLog(id: string, log: LogChange, form: LogForm, views: RowView[], data: FormData): WaitingLog {
  const { resource, tree } = data;
  const chosen = (resource?.sections ?? []).filter((section) => form.sections.includes(section._id));
  const chapters = (resource?.sections ?? []).filter((chapter) => chosen.some((section) => section.parent === chapter._id));
  const own = [
    ...form.topics,
    ...(resource?.topics ?? []),
    ...[...chosen, ...chapters].flatMap((section) => section.topics),
    ...views.flatMap((view) => view.topics),
  ];
  const allTopics = withAbove(tree, own);
  const now = new Date().toISOString();
  const xp = views.map((view) => xpOfRow(view, resource, log.date ?? now));
  const view: StemLog = {
    _id: `${PREFIX}${id}`,
    date: log.date ?? now,
    resourceId: form.resourceId,
    sections: log.sections ?? [],
    topics: form.topics,
    minutes: log.minutes ?? null,
    pages: log.pages ?? null,
    pageCount: log.pageCount ?? null,
    units: log.units ?? 0,
    note: log.note ?? '',
    createdAt: now,
    updatedAt: now,
    allTopics,
    resource: resource && {
      _id: resource._id, title: resource.title, kind: resource.kind, image: resource.image, deleted: false,
    },
    sectionNames: chosen.map((section) => section.name),
    // Without the XP of each row, the log waits for the sum of the computer.
    xp: xp.includes(null) ? 0 : xp.reduce<number>((sum, value) => sum + value!, 0),
    exercises: views.map((row, index) => ({
      attemptId: `${PREFIX}${id}-${index}`,
      exerciseId: `${PREFIX}${id}-${index}`,
      result: row.row.result ?? 'wrong',
      source: row.before || row.isRepeat ? 'redo' : 'first',
      seconds: log.exercises?.[index]?.seconds ?? null,
      xp: xp[index] ?? 0,
      where: {
        resourceId: form.resourceId,
        sectionId: row.group.sectionId,
        number: row.number,
        text: row.number ? null : row.row.text.trim() || null,
      },
      resourceTitle: resource?.title ?? null,
      sectionName: resource?.sections.find((section) => section._id === row.group.sectionId)?.name ?? null,
      topics: row.topics,
      difficulty: row.difficulty ?? 1,
      shares: row.shares,
      unsure: row.unsure,
      retired: false,
      note: row.note,
    })),
  };
  const names = allTopics.map((topic) => tree.get(topic)?.name ?? '');
  const words = foldName([view.note, resource?.title ?? '', ...view.sectionNames, ...names].join(' '));
  return { log, view, words, form };
}

/** A saved log after an edit, for the lists. Its old tries keep their IDs, so the user can edit it again. */
export function editedLog(saved: StemLog, log: LogChange, form: LogForm, views: RowView[], data: FormData): StemLog {
  const { view } = waitingLog(saved._id, { ...log, date: log.date ?? saved.date }, form, views, data);
  let isCertain = true;
  const exercises = view.exercises.map((row, index) => {
    const { samePlace, row: changed } = views[index];
    const old = changed.saved;
    if (!old) return row;
    // A wrong try gives no XP. For another change, only the computer knows the XP.
    const isSame = samePlace && row.result === old.result && row.difficulty === old.difficulty;
    if (!isSame && row.result === 'right') isCertain = false;
    return {
      ...row, attemptId: old.attemptId, exerciseId: samePlace ? old.exerciseId : row.exerciseId, source: old.source,
      xp: row.result === 'right' ? old.xp : 0,
    };
  });
  const isOtherResource = form.resourceId !== saved.resourceId;
  const xp = isCertain && !isOtherResource ? exercises.reduce((sum, row) => sum + row.xp, 0) : 0;
  return { ...view, _id: saved._id, createdAt: saved.createdAt, resource: view.resource ?? (form.resourceId ? saved.resource : null), exercises, xp };
}

/**
 * The XP that the computer gives to a row, see `of_tries` in `Stem/src/xp.rs`. Null when it depends
 * on tries that the computer does not have, or on tries with a later date.
 */
function xpOfRow({ row, before, isRepeat, difficulty }: RowView, resource: StemResourceDetail | null, date: string): number | null {
  if (row.result !== 'right') return 0;
  if (isRepeat || (before && before.lastDate > date)) return null;
  if (before) return before.nextXp || null;
  const multiplier = resource ? resource.xpMultiplier : 1;
  return multiplier && difficulty ? 2 * difficulty * multiplier : null;
}

/** The topics with all topics above them. */
export function withAbove(tree: TopicTree, topics: string[]): string[] {
  const found = new Set<string>();
  const visit = (id: string) => {
    const topic = tree.get(id);
    if (!topic || found.has(id)) return;
    found.add(id);
    topic.parents.forEach(visit);
  };
  topics.forEach(visit);
  return [...found];
}

export function matchesFilter({ view, words }: WaitingLog, filter: StemLogFilter): boolean {
  const time = Date.parse(view.date);
  return (
    (!filter.resource || view.resourceId === filter.resource) &&
    (!filter.section || view.sections.includes(filter.section)) &&
    (!filter.topic || view.allTopics.includes(filter.topic)) &&
    (!filter.from || time >= Date.parse(filter.from)) &&
    (!filter.to || time < Date.parse(filter.to)) &&
    foldName(filter.search ?? '').split(' ').every((word) => words.includes(word))
  );
}

export async function getWaitingLogs(): Promise<(WaitingLog & { id: string; status: OfflineOperation['status'] })[]> {
  const userId = useUserDataStore.getState().user?._id;
  if (!isNativeApp() || !userId) return [];
  const operations = await getOfflineOperations(userId);
  return operations
    .filter((operation) => operation.type === 'stemLog')
    .map(({ id, status, payload }) => ({ ...(payload as unknown as WaitingLog), id, status }));
}

/** Adds the waiting logs to the first page of a list. */
export async function withWaitingLogs(page: StemLogPage, filter: StemLogFilter): Promise<StemLogPage> {
  const saved = applyToLogs(page.logs, await countedRecords());
  const total = page.total - (page.logs.length - saved.length);
  const waiting = (await getWaitingLogs()).filter((log) => matchesFilter(log, filter));
  if (!waiting.length) return { logs: saved.sort((a, b) => b.date.localeCompare(a.date)), total };
  const listed = waiting.map(({ view, status }): ListedLog => ({ ...view, offlineStatus: status }));
  const logs = (filter.page ?? 1) === 1 ? [...listed, ...saved] : saved;
  return {
    logs: logs.sort((a, b) => b.date.localeCompare(a.date)),
    total: total + waiting.length,
  };
}

/**
 * The exercises of waiting logs that the computer does not know, so the form suggests the numbers
 * after them. A number that the computer knows keeps its saved values.
 */
export function withWaitingExercises(exercises: StemExercise[], logs: Pick<WaitingLog, 'view'>[]): StemExercise[] {
  const key = ({ where }: Pick<StemExercise, 'where'>) => `${where.sectionId ?? ''}/${where.number}`;
  const known = new Map(exercises.map((exercise) => [key(exercise), exercise]));
  const own = new Set<string>();
  for (const { view } of logs)
    for (const row of view.exercises) {
      const saved = known.get(key(row));
      if (row.where.number === null || (saved && !own.has(key(row)))) continue;
      own.add(key(row));
      known.set(key(row), {
        _id: row.exerciseId, tries: (saved?.tries ?? 0) + 1, firstResult: saved?.firstResult ?? row.result, lastResult: row.result, lastDate: view.date,
        where: row.where, resourceTitle: row.resourceTitle, sectionName: row.sectionName, topics: row.topics,
        difficulty: row.difficulty, shares: row.shares, unsure: row.unsure, retired: false, note: row.note,
        dueOn: null,
        // The computer computes it from the tries, and it does not have all of them.
        nextXp: 0,
      });
    }
  return [...known.values()];
}

/** The sections after a new log. Keep it equal to `save_log` in `Stem/src/resources.rs`. */
function sectionsAfter(sections: StemSection[], { sections: own = [], doneSections }: LogChange): StemSection[] {
  const statusOf = ({ _id: id, status }: StemSection): SectionStatus => {
    if (!own.includes(id)) return status;
    if (doneSections) return doneSections.includes(id) ? 'done' : 'in-progress';
    return status === 'not-started' ? 'in-progress' : status;
  };
  const after = sections.map((section) => ({ ...section, status: statusOf(section) }));
  const changed = after.filter((section, index) => section.status !== sections[index].status);
  // A chapter follows only a change, because the user can also set its status.
  const chapters = new Set(changed.map((section) => section.parent));
  return after.map((chapter) =>
    chapters.has(chapter._id)
      ? { ...chapter, status: chapterStatus(chapter.status, after.filter((section) => section.parent === chapter._id)) }
      : chapter,
  );
}

/** Shows the statuses that the sections get when the waiting logs reach the computer. */
export function applyStatuses(resource: StemResourceDetail, logs: LogChange[]): StemResourceDetail {
  const own = logs.filter((log) => log.resourceId === resource._id);
  return own.length ? { ...resource, sections: own.reduce(sectionsAfter, resource.sections) } : resource;
}

/** The highest number of the rows with a number. */
const highest = (lastNumber: number | null, rows: StemLog['exercises']) =>
  Math.max(lastNumber ?? 0, ...rows.map((row) => row.where.number ?? 0)) || null;

const minutesOf = (view: StemLog, sign: number, before: number) => Math.max(0, before + sign * (view.minutes ?? 0));

/** Adds the time and the exercises of a waiting log to its resource and sections, or takes them away. */
function applyLog<T extends StemResource & { sections?: StemSection[] }>(resource: T, view: StemLog, sign: 1 | -1): T {
  if (view.resourceId !== resource._id) return resource;
  const rows = view.exercises;
  // The phone does not know the log before a deleted one, so the last log and the last number stay.
  const isNewest = sign === 1 && view.date >= (resource.lastLogAt ?? '');
  const isAdded = sign === 1 ? rows : [];
  return {
    ...resource,
    minutes: minutesOf(view, sign, resource.minutes),
    logs: Math.max(0, resource.logs + sign),
    exercises: {
      ...addTried(resource.exercises, rows, sign),
      lastNumber: highest(resource.exercises.lastNumber, isAdded.filter((row) => row.where.sectionId === null)),
    },
    ...(isNewest ? { lastLogAt: view.date, lastSections: view.sections } : {}),
    ...(resource.sections && {
      sections: resource.sections.map((section) => {
        const isOwn = (row: StemLog['exercises'][number]) => row.where.sectionId === section._id;
        const lastNumber = highest(section.exercises.lastNumber, isAdded.filter(isOwn));
        return {
          ...section,
          minutes: view.sections.includes(section._id) ? minutesOf(view, sign, section.minutes) : section.minutes,
          exercises: { ...addTried(section.exercises, rows.filter(isOwn), sign), lastNumber, count: section.exerciseCount ?? lastNumber },
        };
      }),
    }),
  };
}

export function applyNumbers<T extends StemResource & { sections?: StemSection[] }>(resource: T, steps: LogStep[]): T {
  return signedLogs(steps).reduce((current, [view, sign]) => applyLog(current, view, sign), resource);
}

export async function withWaitingStudy(resource: StemResourceDetail): Promise<StemResourceDetail> {
  const operations = await countedOperations();
  // The logs and the other changes set the statuses in the order of the user.
  const after = operations.reduce((current, { type, status, payload }) => {
    if (type === 'stemRecord') {
      const record = payload as unknown as WaitingRecord;
      if (record.kind !== 'log') return applyToResource(current, { record, status });
      // An edit without its sections does not change a status.
      return record.action === 'change' && record.body.sections ? applyStatuses(current, [record.body]) : current;
    }
    return type === 'stemLog' ? applyStatuses(current, [(payload as unknown as WaitingLog).log]) : current;
  }, resource);
  return applyNumbers(after, await waitingSteps());
}

/** The same for the list, which has the resource with the newest log first. */
export async function withWaitingNumbers(resources: StemResource[]): Promise<StemResource[]> {
  const steps = await waitingSteps();
  if (!steps.length) return resources;
  const newest = ({ lastLogAt, createdAt }: StemResource) => (lastLogAt && lastLogAt > createdAt ? lastLogAt : createdAt);
  return resources.map((resource) => applyNumbers(resource, steps)).sort((a, b) => newest(b).localeCompare(newest(a)));
}

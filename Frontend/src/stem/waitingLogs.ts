import { isNativeApp } from '../utils/nativeRuntime';
import { useUserDataStore } from '../store/userData';
import { getOfflineOperations, type OfflineOperation } from '../offline/offlineStore';
import { chapterStatus } from './sectionStatus';
import { applyToLogs, applyToResource, countedOperations, countedRecords, type WaitingRecord } from './waitingRecords';
import type { StemLogFilter } from '../api/stemApi';
import type { FormData, LogForm, RowView } from './logForm';
import { foldName, type TopicTree } from './topicTree';
import type {
  ExerciseCounts, LogChange, SectionStatus, StemExercise, StemLog, StemLogPage, StemResource, StemResourceDetail, StemSection,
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
  const exercises = view.exercises.map((row, index) => {
    const old = views[index].row.saved;
    if (!old) return row;
    return { ...row, attemptId: old.attemptId, exerciseId: views[index].samePlace ? old.exerciseId : row.exerciseId, source: old.source, xp: 0 };
  });
  // The computer computes the XP again.
  return { ...view, _id: saved._id, createdAt: saved.createdAt, resource: view.resource ?? (form.resourceId ? saved.resource : null), exercises, xp: 0 };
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

function addCounts(counts: ExerciseCounts, rows: StemLog['exercises'], numbered = rows, setCount?: number | null): ExerciseCounts {
  const first = rows.filter((row) => row.source === 'first');
  const lastNumber = Math.max(counts.lastNumber ?? 0, ...numbered.map((row) => row.where.number ?? 0)) || null;
  return {
    tried: counts.tried + first.length,
    right: counts.right + first.filter((row) => row.result === 'right').length,
    // Only a section has a count.
    count: setCount === undefined ? counts.count : (setCount ?? lastNumber),
    lastNumber,
  };
}

const minutesOf = (views: StemLog[]) => views.reduce((sum, view) => sum + (view.minutes ?? 0), 0);

/** Adds the time and the exercises of waiting logs to a resource and to its sections. */
export function applyNumbers<T extends StemResource & { sections?: StemSection[] }>(resource: T, views: StemLog[]): T {
  const own = views.filter((view) => view.resourceId === resource._id);
  if (!own.length) return resource;
  const rows = own.flatMap((view) => view.exercises);
  const newest = own.reduce((one, other) => (other.date >= one.date ? other : one));
  const isNewest = newest.date >= (resource.lastLogAt ?? '');
  return {
    ...resource,
    minutes: resource.minutes + minutesOf(own),
    logs: resource.logs + own.length,
    exercises: addCounts(resource.exercises, rows, rows.filter((row) => row.where.sectionId === null)),
    ...(isNewest ? { lastLogAt: newest.date, lastSections: newest.sections } : {}),
    ...(resource.sections && {
      sections: resource.sections.map((section) => ({
        ...section,
        minutes: section.minutes + minutesOf(own.filter((view) => view.sections.includes(section._id))),
        exercises: addCounts(
          section.exercises, rows.filter((row) => row.where.sectionId === section._id), undefined, section.exerciseCount,
        ),
      })),
    }),
  };
}

/** The computer does not take a rejected log, so that one changes no resource. */
const acceptedLogs = async () => (await getWaitingLogs()).filter(({ status }) => status === 'pending');

export async function withWaitingStudy(resource: StemResourceDetail): Promise<StemResourceDetail> {
  const operations = await countedOperations();
  // The logs and the other changes set the statuses in the order of the user.
  const after = operations.reduce((current, { type, status, payload }) => {
    if (type === 'stemRecord') return applyToResource(current, { record: payload as unknown as WaitingRecord, status });
    return type === 'stemLog' ? applyStatuses(current, [(payload as unknown as WaitingLog).log]) : current;
  }, resource);
  return applyNumbers(after, (await acceptedLogs()).map(({ view }) => view));
}

/** The same for the list, which has the resource with the newest log first. */
export async function withWaitingNumbers(resources: StemResource[]): Promise<StemResource[]> {
  const views = (await acceptedLogs()).map(({ view }) => view);
  if (!views.length) return resources;
  const newest = ({ lastLogAt, createdAt }: StemResource) => (lastLogAt && lastLogAt > createdAt ? lastLogAt : createdAt);
  return resources.map((resource) => applyNumbers(resource, views)).sort((a, b) => newest(b).localeCompare(newest(a)));
}

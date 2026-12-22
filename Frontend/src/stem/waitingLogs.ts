import { isNativeApp } from '../utils/nativeRuntime';
import { useUserDataStore } from '../store/userData';
import { getOfflineOperations, type OfflineOperation } from '../offline/offlineStore';
import type { StemLogFilter } from '../api/stemApi';
import type { FormData, LogForm, RowView } from './logForm';
import { foldName, type TopicTree } from './topicTree';
import type { LogChange, SectionStatus, StemExercise, StemLog, StemLogPage, StemResourceDetail, StemSection } from './types';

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
    // The computer gives the XP when it has the log.
    xp: 0,
    exercises: views.map((row, index) => ({
      attemptId: `${PREFIX}${id}-${index}`,
      exerciseId: `${PREFIX}${id}-${index}`,
      result: row.row.result ?? 'wrong',
      source: row.before || row.isRepeat ? 'redo' : 'first',
      seconds: log.exercises?.[index]?.seconds ?? null,
      xp: 0,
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

function withAbove(tree: TopicTree, topics: string[]): string[] {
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
  const waiting = (await getWaitingLogs()).filter((log) => matchesFilter(log, filter));
  if (!waiting.length) return page;
  const listed = waiting.map(({ view, status }): ListedLog => ({ ...view, offlineStatus: status }));
  const logs = (filter.page ?? 1) === 1 ? [...listed, ...page.logs] : page.logs;
  return {
    logs: logs.sort((a, b) => b.date.localeCompare(a.date)),
    total: page.total + waiting.length,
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
      });
    }
  return [...known.values()];
}

/** The same rule as `chapter_status` in `Stem/src/resources.rs`. */
function chapterStatus(current: SectionStatus, sections: StemSection[]): SectionStatus {
  if (sections.every((section) => section.status === 'done')) return 'done';
  const isStarted = current === 'done' || sections.some((section) => section.status !== 'not-started');
  return isStarted ? 'in-progress' : current;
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

export async function withWaitingStatuses(resource: StemResourceDetail): Promise<StemResourceDetail> {
  // The computer does not take a rejected log, so that one changes nothing.
  const waiting = (await getWaitingLogs()).filter(({ status }) => status === 'pending');
  return applyStatuses(resource, waiting.map(({ log }) => log));
}

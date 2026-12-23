import { isAxiosError } from 'axios';
import { getOfflineOperations, type OfflineOperation } from '../offline/offlineStore';
import { useUserDataStore } from '../store/userData';
import { isNativeApp } from '../utils/nativeRuntime';
import { readOutline } from './outline';
import { chapterStatus } from './sectionStatus';
import type {
  LogChange, ResourceChange, SectionChange, StemLog, StemResource, StemResourceDetail, StemSection, StemTopic, TopicChange,
} from './types';

/** A new, changed, or deleted record that waits on the phone for the computer. */
export type WaitingRecord = {
  id: string;
  /** Names the record in the list of pending changes. */
  name: string;
} & (
  | { kind: 'topic'; action: 'create' | 'change'; body: TopicChange }
  | { kind: 'resource'; action: 'create' | 'change'; body: ResourceChange }
  | { kind: 'section'; action: 'create'; resourceId: string; body: SectionChange }
  | { kind: 'section'; action: 'change'; body: SectionChange }
  /** A table of contents. `ids` has the ID of each line, and `id` is the first one. */
  | { kind: 'section'; action: 'createAll'; resourceId: string; body: { text: string; ids: string[] } }
  /** `view` is the log as the lists show it after the change, and `before` is the one before it. */
  | { kind: 'log'; action: 'change'; body: LogChange; view: StemLog; before: StemLog }
  | { kind: 'log'; action: 'delete'; before: StemLog }
  | { kind: 'topic' | 'resource' | 'section'; action: 'delete' }
);

/** A record with the mark of a change that waits. */
export type Waiting<T> = T & { offlineStatus?: OfflineOperation['status'] };

/** An ID in the format of the server. A log can name the record before the computer has it. */
export function newRecordId(): string {
  const hex = (value: number) => value.toString(16).padStart(8, '0');
  return hex(Math.floor(Date.now() / 1000)) + Array.from(crypto.getRandomValues(new Uint32Array(2)), hex).join('');
}

export function requestOf(record: WaitingRecord): { method: string; url: string; data?: object } {
  const path = `stem/${record.kind}s`;
  switch (record.action) {
    case 'delete':
      return { method: 'delete', url: `${path}/${record.id}` };
    case 'change':
      return { method: 'patch', url: `${path}/${record.id}`, data: record.body };
    case 'createAll':
      return { method: 'post', url: `stem/resources/${record.resourceId}/sections/bulk`, data: record.body };
    case 'create':
      return {
        method: 'post',
        url: record.kind === 'section' ? `stem/resources/${record.resourceId}/sections` : path,
        data: { ...record.body, _id: record.id },
      };
  }
}

const recordOf = ({ type, payload }: Pick<OfflineOperation, 'type' | 'payload'>) =>
  type === 'stemRecord' ? (payload as unknown as WaitingRecord) : null;

/** The IDs of the records that an operation makes. */
export function createdIds(operation: Pick<OfflineOperation, 'type' | 'payload'>): string[] {
  const record = recordOf(operation);
  if (record?.action === 'createAll') return record.body.ids;
  return record?.action === 'create' ? [record.id] : [];
}

/** Whether an operation names one of the records. An ID is long, so no other text has it. */
export function usesOneOf({ payload }: Pick<OfflineOperation, 'payload'>, ids: Iterable<string>): boolean {
  const wanted = [...ids];
  if (!wanted.length) return false;
  const text = JSON.stringify(payload);
  return wanted.some((id) => text.includes(id));
}

const GONE = {
  topic: ['stem.topicNotFound'],
  resource: ['stem.resourceNotFound'],
  section: ['stem.sectionNotFound', 'stem.resourceNotFound'],
  log: ['stem.logNotFound'],
};

/** Whether the computer rejected a change because its record is deleted. */
export function isGone({ type, payload }: Pick<OfflineOperation, 'type' | 'payload'>, error: unknown): boolean {
  const code: unknown = isAxiosError(error) && error.response?.status === 404 && error.response.data?.code;
  if (type === 'stemExercise') return code === 'stem.exerciseNotFound';
  const record = recordOf({ type, payload });
  if (!record || (record.action === 'create' && record.kind !== 'section')) return false;
  return GONE[record.kind].includes(String(code));
}

/**
 * All waiting operations in their order. A rejected change does not count, but a rejected new record
 * does, so the user can repair it on its page.
 */
export async function countedOperations(): Promise<OfflineOperation[]> {
  const userId = useUserDataStore.getState().user?._id;
  if (!isNativeApp() || !userId) return [];
  const operations = await getOfflineOperations(userId);
  return operations.filter((operation) => operation.status === 'pending' || createdIds(operation).length > 0);
}

export interface CountedRecord {
  record: WaitingRecord;
  status: OfflineOperation['status'];
}

export async function countedRecords(): Promise<CountedRecord[]> {
  return (await countedOperations()).flatMap((operation) => {
    const record = recordOf(operation);
    return record ? [{ record, status: operation.status }] : [];
  });
}

export const isCreated = async (id: string | undefined) =>
  Boolean(id) && (await countedOperations()).some((operation) => createdIds(operation).includes(id!));

/** The fields of a form that have another value than the record, so a change of another device stays. */
export function changedFields<Change extends object>(record: object, change: Change): Partial<Change> {
  const before = record as Record<string, unknown>;
  const isOther = ([field, value]: [string, unknown]) =>
    value !== undefined && JSON.stringify(value ?? null) !== JSON.stringify(before[field] ?? null);
  return Object.fromEntries(Object.entries(change).filter(isOther)) as Partial<Change>;
}

// Topics

/** The name as the server compares it. */
const sameName = (name: string) => name.normalize('NFKC').toLowerCase().trim().split(/\s+/).join(' ');

/** The errors of the server that a phone can find alone. Without them, the change would fail much later. */
export function checkTopic(topics: StemTopic[], topic: { _id?: string; name: string; parents: string[] }) {
  const isBeside = (other: StemTopic) =>
    topic.parents.length ? other.parents.some((id) => topic.parents.includes(id)) : !other.parents.length;
  const twin = topics.find((other) => other._id !== topic._id && isBeside(other) && sameName(other.name) === sameName(topic.name));
  if (!topic.name.trim()) throw new Error('Enter a name for the topic.');
  if (twin) throw new Error(`There is already a topic “${twin.name}” at this place.`);
}

export function checkTopicDelete(topics: StemTopic[], topic: StemTopic) {
  if (!topic.parents.length && topics.some(({ parents }) => parents.length === 1 && parents[0] === topic._id))
    throw new Error('This subject has fields. Move or delete them first.');
}

function withLevels<T extends StemTopic>(topics: T[]): T[] {
  const byId = new Map(topics.map((topic) => [topic._id, topic]));
  const levelOf = (id: string): number => 1 + Math.max(0, ...(byId.get(id)?.parents ?? []).filter((parent) => byId.has(parent)).map(levelOf));
  return topics.map((topic) => ({ ...topic, level: levelOf(topic._id) }));
}

const trimmed = <Change extends { name?: string }>(change: Change): Change =>
  change.name === undefined ? change : { ...change, name: change.name.trim() };

export function applyToTopics(topics: StemTopic[], records: CountedRecord[]): Waiting<StemTopic>[] {
  const own = records.filter(({ record }) => record.kind === 'topic');
  if (!own.length) return topics;
  const after = own.reduce<Waiting<StemTopic>[]>((all, { record, status }) => {
    if (record.kind !== 'topic') return all;
    if (record.action === 'delete') {
      const parents = all.find(({ _id: id }) => id === record.id)?.parents ?? [];
      return all
        .filter(({ _id: id }) => id !== record.id)
        .map((topic) =>
          topic.parents.includes(record.id)
            ? { ...topic, parents: [...new Set(topic.parents.flatMap((id) => (id === record.id ? parents : [id])))] }
            : topic,
        );
    }
    const change = { ...trimmed(record.body), offlineStatus: status };
    if (all.some(({ _id: id }) => id === record.id))
      return all.map((topic) => (topic._id === record.id ? { ...topic, ...change } : topic));
    if (record.action !== 'create') return all;
    const parents = record.body.parents ?? [];
    const beside = all.filter((topic) => (parents.length ? topic.parents.some((id) => parents.includes(id)) : !topic.parents.length));
    return [
      ...all,
      {
        _id: record.id, name: '', parents, color: null, archived: false, level: 1, minutes: 0, logs: 0,
        order: 1 + Math.max(0, ...beside.map(({ order }) => order)),
        exercises: { tried: 0, right: 0 },
        ...change,
      },
    ];
  }, topics);
  return withLevels(after);
}

// Resources and sections

function newResource(id: string, body: ResourceChange, createdAt: string): StemResource {
  return {
    _id: id, kind: 'textbook', title: '', authors: [], link: null, image: null, length: null, topics: [],
    allTopics: body.topics ?? [], level: 3, status: 'active', minutes: 0, logs: 0,
    exercises: { tried: 0, right: 0, count: null, lastNumber: null },
    xpAtLevels: [0, 0, 0, 0, 0],
    // Only the computer knows the XP of a level. Zero means that.
    xpMultiplier: 0,
    lastLogAt: null, lastSections: null, createdAt, updatedAt: createdAt,
    ...changeOf(body),
  };
}

function changeOf(body: ResourceChange) {
  return {
    ...body,
    ...(body.title === undefined ? {} : { title: body.title.trim() }),
    ...(body.level === undefined ? {} : { xpMultiplier: 0 }),
  };
}

export function applyToResources(resources: StemResource[], records: CountedRecord[]): Waiting<StemResource>[] {
  return records.reduce<Waiting<StemResource>[]>((all, { record, status }) => {
    if (record.kind !== 'resource') return all;
    if (record.action === 'delete') return all.filter(({ _id: id }) => id !== record.id);
    if (all.some(({ _id: id }) => id === record.id))
      return all.map((resource) => (resource._id === record.id ? { ...resource, ...changeOf(record.body), offlineStatus: status } : resource));
    if (record.action !== 'create') return all;
    return [{ ...newResource(record.id, record.body, timeOfId(record.id)), offlineStatus: status }, ...all];
  }, resources);
}

/** An ID starts with its time in seconds. */
const timeOfId = (id: string) => new Date(parseInt(id.slice(0, 8), 16) * 1000).toISOString();

/** The page of a new resource that the computer does not have. */
export function createdResource(id: string, records: CountedRecord[]): StemResourceDetail | null {
  const found = records.find(({ record }) => record.kind === 'resource' && record.action === 'create' && record.id === id)?.record;
  if (found?.kind !== 'resource' || found.action !== 'create') return null;
  return { ...newResource(id, found.body, timeOfId(id)), sections: [] };
}

function newSection(id: string, resourceId: string, body: SectionChange, order: number): StemSection {
  return {
    _id: id, resourceId, parent: null, name: '', order, topics: [], pages: null, exerciseCount: null,
    status: 'not-started', minutes: 0, exercises: { tried: 0, right: 0, count: body.exerciseCount ?? null, lastNumber: null },
    ...trimmed(body),
  };
}

/** Each chapter, then its sections. */
function inBookOrder<T extends StemSection>(sections: T[]): T[] {
  const sorted = [...sections].sort((a, b) => a.order - b.order);
  const ids = new Set(sections.map(({ _id: id }) => id));
  const chapters = sorted.filter(({ parent }) => !parent || !ids.has(parent)).map((chapter) => ({ ...chapter, parent: null }));
  return chapters.flatMap((chapter) => [chapter, ...sorted.filter(({ parent }) => parent === chapter._id)]);
}

/** The same rule as `save_sections` in `Stem/src/resources.rs`. */
function followSections<T extends StemSection>(before: T[], after: T[]): T[] {
  const old = new Map(before.map((section) => [section._id, section]));
  const chapters = new Set<string | null>();
  /** A chapter that only lost sections can become done, but it does not start again. */
  const left = new Set<string | null>();
  for (const section of after) {
    const known = old.get(section._id);
    if (known?.status !== section.status || known.parent !== section.parent) chapters.add(section.parent);
    if (known && known.parent !== section.parent) left.add(known.parent);
  }
  const kept = new Set(after.map(({ _id: id }) => id));
  before.filter(({ _id: id }) => !kept.has(id)).forEach(({ parent }) => left.add(parent));
  return after.map((chapter) => {
    const own = after.filter(({ parent }) => parent === chapter._id);
    if (!own.length || (!chapters.has(chapter._id) && !left.has(chapter._id))) return chapter;
    const status = chapterStatus(chapter.status, own);
    return chapters.has(chapter._id) || status === 'done' ? { ...chapter, status } : chapter;
  });
}

function sectionsAfter(resourceId: string, sections: Waiting<StemSection>[], { record, status }: CountedRecord): Waiting<StemSection>[] {
  if (record.kind !== 'section') return sections;
  const last = Math.max(0, ...sections.map(({ order }) => order));
  const isKnown = sections.some(({ _id: id }) => id === record.id);
  switch (record.action) {
    case 'delete':
      return isKnown ? sections.filter(({ _id: id }) => id !== record.id) : sections;
    case 'change': {
      const { body } = record;
      const change = (section: StemSection) => ({
        ...section,
        ...trimmed(body),
        ...(body.exerciseCount === undefined
          ? {}
          : { exercises: { ...section.exercises, count: body.exerciseCount ?? section.exercises.lastNumber } }),
        offlineStatus: status,
      });
      return sections.map((section) => (section._id === record.id ? change(section) : section));
    }
    case 'create':
      if (record.resourceId !== resourceId || isKnown) return sections;
      return [...sections, { ...newSection(record.id, resourceId, record.body, last + 1), offlineStatus: status }];
    case 'createAll': {
      if (record.resourceId !== resourceId || isKnown) return sections;
      const { text, ids } = record.body;
      let index = 0;
      const add = (name: string, parent: string | null) => {
        const section = { ...newSection(ids[index], resourceId, { name, parent }, last + 1 + index), offlineStatus: status };
        index += 1;
        return section;
      };
      const added = readOutline(text).flatMap(({ name, sections: below }) => {
        const chapter = add(name, null);
        return [chapter, ...below.map((lower) => add(lower, chapter._id))];
      });
      return [...sections, ...added];
    }
  }
}

/** The number of lines of a table of contents, and so the number of IDs that it needs. */
export const countLines = (text: string) => readOutline(text).reduce((sum, { sections }) => sum + 1 + sections.length, 0);

export function applyToResource(resource: StemResourceDetail, counted: CountedRecord): Waiting<StemResourceDetail> {
  const { record, status } = counted;
  if (record.kind === 'resource' && record.id === resource._id && record.action !== 'delete')
    return { ...resource, ...changeOf(record.body), offlineStatus: status };
  const after = sectionsAfter(resource._id, resource.sections, counted);
  if (after === resource.sections) return resource;
  const sections = inBookOrder(after);
  // The server lets a new table of contents leave the chapters as they are.
  return { ...resource, sections: record.action === 'createAll' ? sections : followSections(resource.sections, sections) };
}

// Logs

/** Shows the changed logs, and leaves out the deleted ones. */
export function applyToLogs(logs: StemLog[], records: CountedRecord[]): Waiting<StemLog>[] {
  return records.reduce<Waiting<StemLog>[]>((all, { record, status }) => {
    if (record.kind !== 'log') return all;
    if (record.action === 'delete') return all.filter(({ _id: id }) => id !== record.id);
    return all.map((log) => (log._id === record.id ? { ...record.view, offlineStatus: status } : log));
  }, logs);
}

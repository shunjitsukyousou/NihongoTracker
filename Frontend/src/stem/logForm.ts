import type { LogMoment } from '../utils/logTimes';
import type { NewPhoto } from './photos';
import type { ExerciseLine } from './exerciseLine';
import { topicsOfNumber } from './sections';
import type { TopicTree } from './topicTree';
import type {
  AttemptResult,
  LogChange,
  LogRowInput,
  Rating,
  StemExercise,
  StemLog,
  StemLogRow,
  StemPhoto,
  StemResourceDetail,
  StemSection,
  WrongCause,
} from './types';

export const MAX_NUMBER = 10_000;
export const MAX_ROWS = 200;
const MAX_MINUTES = 24 * 60;

/**
 * One exercise of the form. A null field means that the user did not change it, so the form shows
 * the value of the saved exercise and does not send it.
 */
export interface FormRow {
  key: string;
  group: string;
  /** The place after the first number of the group. A removed row does not change the others. */
  offset: number;
  /** A number that belongs to the row. Null follows the first number of the group. */
  number: string | null;
  text: string;
  /** Null for a problem that the timer measured without a result. */
  result: AttemptResult | null;
  /** Why the try went wrong. A right try does not send it. */
  cause: WrongCause | null;
  difficulty: Rating | null;
  topics: string[] | null;
  shares: Record<string, number> | null;
  unsure: boolean | null;
  note: string | null;
  /** What the problem says. */
  problem: string | null;
  /** The photos that go to the server after the log. */
  photos: NewPhoto[];
  timeMinutes: string;
  timeSeconds: string;
  /** The row in the saved log. */
  saved?: StemLogRow;
  /** The number that the timer measured. The same exercise can come more than once in a session. */
  timed?: string;
}

/** The fields that belong to the exercise, and not to one try of it. */
type ExerciseFields = Pick<FormRow, 'difficulty' | 'topics' | 'shares' | 'unsure' | 'note' | 'problem'>;
const EXERCISE_FIELDS = ['difficulty', 'topics', 'shares', 'unsure', 'note', 'problem'] as const;

/** The exercises of one topic in one section. */
export interface FormGroup {
  id: string;
  topic: string;
  sectionId: string | null;
  /** The first number that the user entered. Empty means the next free number. */
  from: string;
  /** A new exercise gets all topics of its section, by their ranges, and not only `topic`. */
  bySection?: boolean;
}

export interface LogForm {
  resourceId: string | null;
  sections: string[];
  /** The "Done" boxes that the user changed. The other ones show the status of the section. */
  done: Record<string, boolean>;
  topics: string[];
  hours: string;
  minutes: string;
  pageKind: 'range' | 'count';
  pageFrom: string;
  pageTo: string;
  pageCount: string;
  units: string;
  /** YYYY-MM-DD */
  date: string;
  note: string;
  /**
   * The time of the timer that belongs to no exercise. While it is here, the time of the log follows
   * the times of the rows. Null after a change of the time of the log, and without the timer.
   */
  extraSeconds: number | null;
  groups: FormGroup[];
  rows: FormRow[];
}

/** The saved data that the form reads. */
export interface FormData {
  resource: StemResourceDetail | null;
  /** The exercises of the resource that have a try. */
  exercises: StemExercise[];
  tree: TopicTree;
  /** The log to change. */
  log: StemLog | null;
}

let lastKey = 0;
const newKey = () => `row-${(lastKey += 1)}`;

export function emptyForm(date: string): LogForm {
  return {
    resourceId: null,
    sections: [],
    done: {},
    topics: [],
    hours: '',
    minutes: '',
    pageKind: 'range',
    pageFrom: '',
    pageTo: '',
    pageCount: '',
    units: '',
    date,
    note: '',
    extraSeconds: null,
    groups: [],
    rows: [],
  };
}

const text = (value: number | null | undefined) => (value ? String(value) : '');

/** Fills the form with a saved log. */
export function formOfLog(log: StemLog, date: string): LogForm {
  const groups: FormGroup[] = [];
  const rows = log.exercises.map((saved): FormRow => {
    const topic = saved.topics[0] ?? '';
    const { sectionId, number } = saved.where;
    let group = groups.find((other) => other.topic === topic && other.sectionId === sectionId);
    if (!group) {
      group = { id: `${topic}/${sectionId ?? ''}`, topic, sectionId, from: '' };
      groups.push(group);
    }
    return {
      // The place of a saved row does not count, so a new row gets the next free number.
      ...newRow(group.id, -1),
      number: number === null ? null : String(number),
      text: saved.where.text ?? '',
      result: saved.result,
      cause: saved.cause,
      timeMinutes: text(Math.floor((saved.seconds ?? 0) / 60)),
      timeSeconds: text((saved.seconds ?? 0) % 60),
      saved,
    };
  });
  const minutes = log.minutes ?? 0;
  return {
    resourceId: log.resourceId,
    sections: log.sections,
    done: {},
    topics: log.topics,
    hours: text(Math.floor(minutes / 60)),
    minutes: text(Math.round((minutes % 60) * 100) / 100),
    pageKind: log.pageCount ? 'count' : 'range',
    pageFrom: text(log.pages?.from),
    pageTo: text(log.pages?.to),
    pageCount: text(log.pageCount),
    units: text(log.units),
    date,
    note: log.note,
    extraSeconds: null,
    groups,
    rows,
  };
}

function newRow(group: string, offset: number): FormRow {
  return {
    key: newKey(),
    group,
    offset,
    number: null,
    text: '',
    result: 'right',
    cause: null,
    difficulty: null,
    topics: null,
    shares: null,
    unsure: null,
    note: null,
    problem: null,
    photos: [],
    timeMinutes: '',
    timeSeconds: '',
  };
}

/** The section for the exercises of a topic: a selected one that has the topic, or the first one. */
export function defaultSection(
  topic: string,
  sections: string[],
  resource: StemResourceDetail | null,
) {
  const selected = (resource?.sections ?? []).filter((section) => sections.includes(section._id));
  return (selected.find((section) => section.topics.includes(topic)) ?? selected[0])?._id ?? null;
}

/**
 * Selects another resource. The rows stay, and their sections and numbers start again. The resource
 * of the saved log (`start`) gives the saved rows their own places back.
 */
export function withResource(
  form: LogForm,
  resource: { _id: string; lastSections: string[] | null } | null,
  start?: LogForm,
): LogForm {
  if (start && (resource?._id ?? null) === start.resourceId) {
    const saved = new Map(start.rows.map((row) => [row.key, row]));
    const others = form.groups.filter(
      (group) => !start.groups.some((other) => other.id === group.id),
    );
    return {
      ...form,
      resourceId: start.resourceId,
      sections: start.sections,
      groups: [
        ...start.groups,
        ...others.map((group) => ({ ...group, sectionId: null, from: '' })),
      ],
      rows: form.rows.map((row) => {
        const old = saved.get(row.key);
        return old
          ? { ...row, group: old.group, offset: old.offset, number: old.number, text: old.text }
          : { ...row, number: null };
      }),
    };
  }
  return {
    ...form,
    resourceId: resource?._id ?? null,
    // A deleted section can still be in the last log. The form leaves it out when it has the sections.
    sections: resource?.lastSections ?? [],
    groups: form.groups.map((group) => ({ ...group, sectionId: null, from: '' })),
    rows: form.rows.map((row) => ({ ...row, number: null })).map(restartOffsets(form)),
  };
}

/** Gives the rows of each group the offsets 0, 1, 2, and so on. */
function restartOffsets(form: LogForm) {
  const next = new Map<string, number>();
  const known = new Set(form.groups.map((group) => group.id));
  return (row: FormRow): FormRow => {
    const offset = known.has(row.group) ? (next.get(row.group) ?? 0) : 0;
    next.set(row.group, offset + 1);
    return { ...row, offset };
  };
}

/** Selects the sections. Exercises without a section go to one of them. */
export function withSections(
  form: LogForm,
  sections: string[],
  resource: StemResourceDetail | null,
): LogForm {
  const moved = new Set<string>();
  const groups = form.groups.map((group) => {
    const hasSaved = form.rows.some((row) => row.group === group.id && row.saved);
    if (group.sectionId || hasSaved) return group;
    moved.add(group.id);
    return { ...group, sectionId: defaultSection(group.topic, sections, resource) };
  });
  return {
    ...form,
    sections,
    groups,
    rows: form.rows.map((row) => (moved.has(row.group) ? { ...row, number: null } : row)),
  };
}

/** After a change of the form, sets the time of the log to the times of the timer and its rows. */
export function followTime(before: LogForm, after: LogForm): LogForm {
  if (typeof after.extraSeconds !== 'number') return after;
  if (before.hours !== after.hours || before.minutes !== after.minutes) return { ...after, extraSeconds: null };
  return rowSeconds(before) === rowSeconds(after) ? after : withTimedMinutes(after);
}

/**
 * Adds the presses of another window or of the notification to an open form of the timer. `before`
 * and `after` are the forms that the timer gives without and with them. What the user changed stays.
 */
export function mergeTimed(form: LogForm, before: LogForm, after: LogForm): LogForm {
  const byKey = (rows: FormRow[]) => new Map(rows.map((row) => [row.key, row]));
  const [old, next] = [byKey(before.rows), byKey(after.rows)];
  // Another resource has other sections and numbers.
  const isMoved = form.resourceId !== after.resourceId;
  const kept = form.rows
    .filter((row) => !old.has(row.key) || next.has(row.key))
    .map((row) => {
      const [from, to] = [old.get(row.key), next.get(row.key)];
      if (!from || !to) return row;
      const fields = (isMoved ? TIMED_FIELDS : [...TIMED_FIELDS, ...PLACE_FIELDS]).filter((field) => from[field] !== to[field]);
      return { ...row, ...Object.fromEntries(fields.map((field) => [field, to[field]])) };
    });
  const added = after.rows
    .filter((row) => !old.has(row.key))
    .map((row) => (isMoved ? { ...row, number: null, timed: undefined } : row));
  const rows = [...kept, ...added];
  const known = new Set(form.groups.map((group) => group.id));
  const groups = [
    ...form.groups,
    ...after.groups.filter((group) => !known.has(group.id)).map((group) => (isMoved ? { ...group, sectionId: null } : group)),
  ];
  const sections = isMoved ? [] : after.sections.filter((id) => !before.sections.includes(id) && !form.sections.includes(id));
  return withTimedMinutes({
    ...form,
    sections: [...form.sections, ...sections],
    extraSeconds: typeof form.extraSeconds === 'number' ? form.extraSeconds + after.extraSeconds! - before.extraSeconds! : null,
    groups: groups.filter((group) => rows.some((row) => row.group === group.id)),
    rows,
  });
}

const TIMED_FIELDS = ['result', 'timeMinutes', 'timeSeconds'] as const;
const PLACE_FIELDS = ['group', 'offset', 'number', 'text', 'timed'] as const;

const rowSeconds = (form: LogForm) => form.rows.reduce((total, row) => total + (readSeconds(row) ?? 0), 0);

function withTimedMinutes(form: LogForm): LogForm {
  if (typeof form.extraSeconds !== 'number') return form;
  const minutes = Math.max(1, Math.round((form.extraSeconds + rowSeconds(form)) / 60));
  return { ...form, hours: minutes >= 60 ? String(Math.floor(minutes / 60)) : '', minutes: String(minutes % 60) };
}

/** Gives a topic to the groups without one, such as the problems of a timer that had no topic. */
export function adoptTopic(form: LogForm, resource: StemResourceDetail | null): LogForm {
  if (!form.groups.some((group) => !group.topic)) return form;
  const topic = form.topics[0] ?? inheritedTopics(form, resource)[0] ?? '';
  return { ...form, groups: form.groups.map((group) => (group.topic ? group : { ...group, topic })) };
}

/** Tells that the number comes from the timer or from the saved log, so it is no typing mistake. */
const hasSureNumber = ({ number, timed, saved }: FormRow) =>
  number !== null && (number === timed || (Boolean(saved) && Number(number) === saved!.where.number));

/** Tells that two rows are tries of one exercise. Without a sure number, it is a mistake instead. */
const isSameExercise = (one: FormRow, other: FormRow) =>
  one.group === other.group && Number(one.number) === Number(other.number) && hasSureNumber(one) && hasSureNumber(other);

/** The fields that change. A function gets the row of now, for a change that ends later, such as a photo. */
export type RowChange = Partial<FormRow> | ((row: FormRow) => Partial<FormRow>);

/** Changes a row. A field of the exercise also changes in its other tries of this form. */
export function changeRow(form: LogForm, key: string, update: RowChange): LogForm {
  const row = form.rows.find((other) => other.key === key);
  if (!row) return form;
  const change = typeof update === 'function' ? update(row) : update;
  const changed = { ...row, ...change };
  const shared: Partial<ExerciseFields> = Object.fromEntries(
    EXERCISE_FIELDS.filter((field) => field in change).map((field) => [field, change[field]]),
  );
  return {
    ...form,
    rows: form.rows.map((other) => {
      if (other.key === key) return changed;
      return isSameExercise(changed, other) ? { ...other, ...shared } : other;
    }),
  };
}

/** Changes the section or the first number of a group. All its rows get new numbers. */
export function changeGroup(form: LogForm, group: FormGroup, change: Partial<FormGroup>): LogForm {
  const inGroup = form.rows.filter((row) => row.group === group.id).map((row) => row.key);
  return {
    ...form,
    groups: form.groups.map((other) => (other.id === group.id ? { ...other, ...change } : other)),
    rows: form.rows.map((row) =>
      row.group === group.id ? { ...row, number: null, offset: inGroup.indexOf(row.key) } : row,
    ),
  };
}

/** Adds rows at the end of a group, or removes them from its end. */
export function setCount(form: LogForm, group: FormGroup, count: number): LogForm {
  const own = form.rows.filter((row) => row.group === group.id);
  const others = form.rows.filter((row) => row.group !== group.id);
  const wanted = Math.min(Math.max(0, count), Math.max(own.length, MAX_ROWS - others.length));
  const next = Math.max(-1, ...own.map((row) => row.offset)) + 1;
  const added = Array.from({ length: Math.max(0, wanted - own.length) }, (_, index) =>
    newRow(group.id, next + index),
  );
  const rows = [...own.slice(0, wanted), ...added];
  const groups = form.groups.filter((other) => other.id !== group.id || rows.length);
  if (rows.length && !groups.some((other) => other.id === group.id)) groups.push(group);
  return { ...form, groups, rows: [...others, ...rows] };
}

/** The group for exercises that the user named by their section only. */
export function groupOfSection(sectionId: string | null, topics: string[], resource: StemResourceDetail | null): FormGroup {
  const section = resource?.sections.find((other) => other._id === sectionId);
  const chapter = resource?.sections.find((other) => other._id === section?.parent);
  const topic = section?.topics[0] ?? chapter?.topics[0] ?? topics[0] ?? resource?.topics[0] ?? '';
  return section && section.topics.length > 1
    ? { id: `section/${section._id}`, topic, sectionId, from: '', bySection: true }
    : { id: `${topic}/${sectionId ?? ''}`, topic, sectionId, from: '' };
}

/** Adds the exercises of a line. A number that the log has already only gets its result. */
export function addLine(form: LogForm, { numbers, wrong }: ExerciseLine, sectionId: string | null, data: FormData): LogForm | { error: string } {
  const views = readRows(form, data).filter((view) => view.number !== null && view.group.sectionId === sectionId);
  // The last one is the newest try, when the timer has more than one.
  const old = new Map(views.map((view) => [view.number!, view.row.key]));
  const fresh = numbers.filter((number) => !old.has(number));
  if (form.rows.length + fresh.length > MAX_ROWS) return { error: `A log has at most ${MAX_ROWS} exercises.` };
  const resultOf = (number: number): AttemptResult => (wrong.includes(number) ? 'wrong' : 'right');
  const results = new Map(numbers.flatMap((number) => (old.has(number) ? [[old.get(number)!, resultOf(number)] as const] : [])));

  const wanted = groupOfSection(sectionId, form.topics, data.resource);
  const known = form.groups.find((group) => group.id === wanted.id && group.sectionId === sectionId);
  const group = known ?? { ...wanted, id: form.groups.some((other) => other.id === wanted.id) ? `${wanted.id}/${newKey()}` : wanted.id };
  // More numbers in the section change the next free one, so each row keeps the number that it shows.
  const shown = new Map(views.map((view) => [view.row.key, view.number!]));
  const first = Math.min(...fresh, ...views.filter((view) => view.group.id === group.id).map((view) => view.number!));
  const rows = form.rows.map((row) => {
    const number = shown.get(row.key);
    const place = number === undefined ? {} : { number: String(number), ...(row.group === group.id ? { offset: number - first } : {}) };
    return { ...row, ...place, result: results.get(row.key) ?? row.result };
  });
  if (!fresh.length) return { ...form, rows };
  const added = fresh.map((number): FormRow => ({ ...newRow(group.id, number - first), number: String(number), result: resultOf(number) }));
  const next = { ...group, from: String(first) };
  return {
    ...form,
    groups: known ? form.groups.map((other) => (other === known ? next : other)) : [...form.groups, next],
    rows: [...rows, ...added],
  };
}

export function removeRow(form: LogForm, key: string): LogForm {
  const rows = form.rows.filter((row) => row.key !== key);
  return {
    ...form,
    rows,
    groups: form.groups.filter((group) => rows.some((row) => row.group === group.id)),
  };
}

/** A row with the values that the form shows. */
export interface RowView {
  row: FormRow;
  group: FormGroup;
  /** The number, the text, or the place in the form. */
  label: string;
  /** Null when the row has no valid number, or when it has a text. */
  number: number | null;
  /** The saved values of the exercise. Null for a new one. */
  exercise: Pick<StemLogRow, 'topics' | 'shares' | 'unsure' | 'note' | 'problem' | 'difficulty'> | null;
  /** An earlier row has the first try of this exercise, and gives this one its values. */
  isRepeat: boolean;
  /** The last try of the exercise, when the row has a new try of it. */
  before: StemExercise | null;
  /** The exercise has a try outside this row, so a change of its fields changes that one too. */
  hasOtherTries: boolean;
  /** The place is the one of the saved row. */
  samePlace: boolean;
  difficulty: Rating | null;
  topics: string[];
  subjects: string[];
  /** The part of each subject. Null for even parts. */
  shares: Record<string, number> | null;
  unsure: boolean;
  note: string;
  problem: string;
  /** The saved photos of the exercise at this place. */
  photos: StemPhoto[];
}

export function subjectsOf(tree: TopicTree, topics: string[]): string[] {
  const found = new Set<string>();
  const visit = (id: string) => {
    const topic = tree.get(id);
    if (!topic) return;
    if (topic.parents.length) topic.parents.forEach(visit);
    else found.add(id);
  };
  topics.forEach(visit);
  return [...found].sort();
}

export function whole(value: string, max: number): number | null {
  const number = /^\d{1,6}$/.test(value.trim()) ? Number(value) : 0;
  return number >= 1 && number <= max ? number : null;
}

const placeKey = (section: string | null, number: number) => `${section ?? ''}/${number}`;

/** The rows by group, with their numbers and the values of the exercises that already exist. */
export function readRows(form: LogForm, { resource, exercises, tree, log }: FormData): RowView[] {
  const tried = new Map(
    exercises.flatMap((exercise) =>
      exercise.where.number === null
        ? []
        : [[placeKey(exercise.where.sectionId, exercise.where.number), exercise]],
    ),
  );
  const highest = new Map<string, number>();
  for (const { where } of exercises) {
    const place = where.sectionId ?? '';
    highest.set(place, Math.max(highest.get(place) ?? 0, where.number ?? 0));
  }
  const views: RowView[] = [];
  for (const group of form.groups) {
    const place = group.sectionId ?? '';
    const section = group.bySection ? resource?.sections.find((other) => other._id === group.sectionId) : undefined;
    const start = whole(group.from, MAX_NUMBER) ?? (highest.get(place) ?? 0) + 1;
    for (const row of form.rows.filter((other) => other.group === group.id)) {
      const wanted = row.number === null ? start + row.offset : whole(row.number, MAX_NUMBER);
      const number = form.resourceId && wanted && wanted <= MAX_NUMBER ? wanted : null;
      if (number) highest.set(place, Math.max(highest.get(place) ?? 0, number));
      const { saved } = row;
      const samePlace =
        Boolean(saved) &&
        form.resourceId === (log?.resourceId ?? null) &&
        saved!.where.sectionId === group.sectionId &&
        saved!.where.number === number &&
        (saved!.where.text ?? '') === row.text.trim();
      const known =
        number && !samePlace ? (tried.get(placeKey(group.sectionId, number)) ?? null) : null;
      const first = views.find((view) => !view.isRepeat && isSameExercise(view.row, row));
      // A saved row with a new number starts with the values that it had. The server does the same.
      const exercise = (samePlace ? saved : (first ?? known ?? saved)) ?? null;
      const ofSection = topicsOfNumber(section, number);
      const ofGroup = ofSection.length || !group.topic ? ofSection : [group.topic];
      const topics = row.topics ?? (exercise?.topics.length ? exercise.topics : ofGroup);
      const subjects = subjectsOf(tree, topics);
      const shares = row.shares ?? exercise?.shares ?? null;
      const fits = shares && Object.keys(shares).sort().join() === subjects.join();
      views.push({
        row,
        group,
        label:
          (form.resourceId
            ? (row.number ?? (row.text || String(start + row.offset)))
            : row.text.trim()) || String(views.length + 1),
        number,
        exercise,
        isRepeat: Boolean(first),
        before: first ? null : known,
        hasOtherTries: Boolean(known) || (samePlace && saved!.source !== 'first'),
        samePlace,
        difficulty: row.difficulty ?? exercise?.difficulty ?? null,
        topics,
        subjects,
        shares: fits ? shares : null,
        unsure: row.unsure ?? exercise?.unsure ?? false,
        note: row.note ?? exercise?.note ?? '',
        problem: row.problem ?? exercise?.problem ?? '',
        photos: (samePlace ? saved : known)?.photos ?? [],
      });
    }
  }
  return views;
}

/** The topics that the log gets from its resource and sections. */
export function inheritedTopics(form: LogForm, resource: StemResourceDetail | null): string[] {
  const sections = (resource?.sections ?? []).filter((section) =>
    form.sections.includes(section._id),
  );
  // A section also counts for the topics of its chapter.
  const chapters = (resource?.sections ?? []).filter((chapter) =>
    sections.some((section) => section.parent === chapter._id),
  );
  return [
    ...new Set(
      [...sections, ...chapters]
        .flatMap((section) => section.topics)
        .concat(resource?.topics ?? []),
    ),
  ];
}

/** The deleted sections that a saved log still has. A save keeps them. */
export function deletedSections(form: LogForm, { resource, log }: FormData): string[] {
  if (!log || form.resourceId !== log.resourceId) return [];
  return form.sections.filter(
    (id) => log.sections.includes(id) && !resource?.sections.some((section) => section._id === id),
  );
}

export interface FormErrors {
  time?: string;
  pages?: string;
  units?: string;
  date?: string;
  topics?: string;
  rows: Record<string, string>;
}

function readTime(form: LogForm): number | null {
  const isNumber = (value: string) => /^\d{0,4}([.,]\d{1,2})?$/.test(value.trim());
  if (!isNumber(form.hours) || !isNumber(form.minutes)) return null;
  const read = (value: string) => Number(value.trim().replace(',', '.') || 0);
  const minutes = Math.round((read(form.hours) * 60 + read(form.minutes)) * 100) / 100;
  return minutes <= MAX_MINUTES ? minutes : null;
}

/** The seconds of two fields, null when both are empty, and undefined for a wrong value. */
export function readSeconds(row: Pick<FormRow, 'timeMinutes' | 'timeSeconds'>): number | null | undefined {
  const isWhole = (value: string) => /^\d{0,5}$/.test(value.trim());
  if (!isWhole(row.timeMinutes) || !isWhole(row.timeSeconds)) return undefined;
  const seconds = Number(row.timeMinutes) * 60 + Number(row.timeSeconds);
  if (seconds > MAX_MINUTES * 60) return undefined;
  return row.timeMinutes.trim() || row.timeSeconds.trim() ? seconds : null;
}

/** The same rules as the server, so the user sees all errors at once and beside their fields. */
export function checkForm(form: LogForm, views: RowView[], data: FormData): FormErrors {
  const errors: FormErrors = { rows: {} };
  const minutes = readTime(form);
  if (minutes === null) errors.time = 'Enter a time of at most one day.';
  else if (!minutes && !views.length) errors.time = 'Enter the time or at least one exercise.';

  if (form.pageKind === 'range' && (form.pageFrom.trim() || form.pageTo.trim())) {
    const first = whole(form.pageFrom || form.pageTo, 100_000);
    const last = whole(form.pageTo || form.pageFrom, 100_000);
    if (!first || !last || first > last)
      errors.pages = 'Enter a page range from the first to the last page.';
  }
  if (form.pageKind === 'count' && form.pageCount.trim() && !whole(form.pageCount, 100_000))
    errors.pages = 'Enter a whole number of pages.';
  if (form.units.trim() && form.units.trim() !== '0' && !whole(form.units, 100_000))
    errors.units = 'Enter a whole number.';
  const day = new Date(`${form.date}T00:00:00Z`);
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(form.date) ||
    Number.isNaN(day.getTime()) ||
    day.toISOString().slice(0, 10) !== form.date
  )
    errors.date = 'Enter a date such as 2026-12-31.';
  // The form does not know the topics of deleted records, so the server checks those logs.
  const isKnown = !deletedSections(form, data).length && !(form.resourceId && !data.resource);
  if (
    isKnown &&
    !form.topics.length &&
    !inheritedTopics(form, data.resource).length &&
    !views.some((view) => view.topics.length)
  )
    errors.topics = 'Select at least one topic.';

  const places = new Map<string, FormRow[]>();
  for (const { number, group, row } of views) {
    if (!number) continue;
    const key = placeKey(group.sectionId, number);
    places.set(key, [...(places.get(key) ?? []), row]);
  }
  const isTwice = (rows: FormRow[]) => rows.some((row) => !isSameExercise(row, rows[0])) && rows.length > 1;
  for (const view of views) {
    const { row, number, group } = view;
    let error: string | undefined;
    if (!row.result) error = 'Mark it as right or wrong.';
    else if (form.resourceId && !number && !view.samePlace)
      error = `Enter a number from 1 to ${MAX_NUMBER}.`;
    else if (number && isTwice(places.get(placeKey(group.sectionId, number))!))
      error = 'This number is twice in the log.';
    else if (!form.resourceId && !row.text.trim() && (row.result === 'wrong' || view.unsure))
      error = 'Write where this exercise is, so you can find it for a review.';
    else if (!view.topics.length) error = 'Select a topic for this exercise.';
    else if (view.shares && !Object.values(view.shares).some((part) => part > 0))
      error = 'One subject needs a part above 0.';
    else if (readSeconds(row) === undefined) error = 'Enter a time of at most one day.';
    if (error) errors.rows[row.key] = error;
  }
  return errors;
}

export function hasErrors({ rows, ...fields }: FormErrors) {
  return Object.keys(rows).length > 0 || Object.values(fields).some(Boolean);
}

export function isDone(form: LogForm, section: Pick<StemSection, '_id' | 'status'>) {
  return form.done[section._id] ?? section.status === 'done';
}

/** The request of a form without errors. `date` is the moment of the log, or nothing to keep it. */
export function logOfForm(form: LogForm, views: RowView[], data: FormData, moment?: LogMoment): LogChange {
  const sections = [
    ...(data.resource?.sections.map((section) => section._id) ?? []),
    ...deletedSections(form, data),
  ];
  const chosen = (data.resource?.sections ?? []).filter((section) => form.sections.includes(section._id));
  const range = form.pageKind === 'range' && (form.pageFrom.trim() || form.pageTo.trim());
  return {
    ...(moment?.date
      ? { ...moment, date: moment.date.toISOString(), dayOnly: moment.dayOnly ?? false }
      : {}),
    resourceId: form.resourceId,
    sections: form.sections.filter((id) => sections.includes(id)),
    // Without a change, the server starts the sections and keeps the ones that are done.
    ...(chosen.some((section) => section._id in form.done)
      ? { doneSections: chosen.filter((section) => isDone(form, section)).map((section) => section._id) }
      : {}),
    topics: form.topics,
    minutes: readTime(form) || null,
    pages: range
      ? { from: Number(form.pageFrom || form.pageTo), to: Number(form.pageTo || form.pageFrom) }
      : null,
    pageCount: form.pageKind === 'count' && form.pageCount.trim() ? Number(form.pageCount) : null,
    units: Number(form.units || 0),
    note: form.note.trim(),
    exercises: views.map((view): LogRowInput => {
      const { row, exercise } = view;
      const seconds = readSeconds(row) ?? null;
      const { saved } = row;
      return {
        ...(saved ? { attemptId: saved.attemptId } : {}),
        ...(view.samePlace
          ? {}
          : {
              where: form.resourceId
                ? { sectionId: view.group.sectionId, number: view.number }
                : { text: row.text.trim() || null },
            }),
        // `checkForm` stops a row without a result.
        result: row.result!,
        ...(!exercise || row.topics || !exercise.topics.length ? { topics: view.topics } : {}),
        ...(row.difficulty ? { difficulty: row.difficulty } : {}),
        ...(row.shares && view.shares && view.subjects.length > 1 ? { shares: view.shares } : {}),
        ...(row.unsure === null ? {} : { unsure: view.unsure }),
        ...(row.note === null ? {} : { note: view.note.trim() }),
        ...(row.problem === null ? {} : { problem: view.problem.trim() }),
        ...(seconds === (saved?.seconds ?? null) ? {} : { seconds }),
        // The server removes the cause of a try that becomes right.
        ...(row.result === 'right' || row.cause === (saved?.cause ?? null) ? {} : { cause: row.cause }),
      };
    }),
  };
}

/** The new photos of the form, each with the exercise that its row has in the saved log. */
export function photosToAdd(views: RowView[], saved: StemLog): { exerciseId: string; photo: NewPhoto }[] {
  return views.flatMap(({ row }, index) => {
    // The server keeps the order of the rows that the form sent, but an unchanged log is not sent.
    const own = row.saved ? saved.exercises.find((other) => other.attemptId === row.saved!.attemptId) : saved.exercises[index];
    return own ? row.photos.map((photo) => ({ exerciseId: own.exerciseId, photo })) : [];
  });
}

/**
 * The parts of an edit that differ from the saved log. The server keeps one time for each part, so a
 * part that the user did not change must not replace a change of another device.
 */
export function changedParts(log: StemLog, change: LogChange): LogChange {
  const { date, resourceId, sections, doneSections, exercises, pages, pageCount, ...others } = change;
  const isSame = (one: unknown, other: unknown) => JSON.stringify(one ?? null) === JSON.stringify(other ?? null);
  const isSameRow = (row: LogRowInput, index: number) => {
    const { attemptId, result, ...fields } = row;
    const saved = log.exercises[index];
    return attemptId === saved?.attemptId && result === saved.result && !Object.keys(fields).length;
  };
  const isSameStudy =
    !doneSections &&
    isSame(resourceId, log.resourceId) &&
    isSame([...(sections ?? [])].sort(), [...log.sections].sort()) &&
    exercises?.length === log.exercises.length &&
    exercises.every(isSameRow);
  return {
    ...(date ? { date } : {}),
    ...(isSameStudy ? {} : { resourceId, sections, ...(doneSections ? { doneSections } : {}), exercises }),
    ...(isSame(pages, log.pages) && isSame(pageCount, log.pageCount) ? {} : { pages, pageCount }),
    ...Object.fromEntries(Object.entries(others).filter(([field, value]) => !isSame(value, log[field as keyof StemLog]))),
  };
}

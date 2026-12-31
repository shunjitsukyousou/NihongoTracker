import type { LogTimes } from '../utils/logTimes';
import type { TargetSource } from '../utils/sessionTarget';
import { groupOfSection, type LogForm } from './logForm';
import type { AttemptResult, StemResourceDetail } from './types';

/**
 * The problem timer. It keeps only the presses with their moments and computes all times from them,
 * so nothing gets lost when the app stops. `ProblemTimer.java` reads the same list for the
 * notification, and `problemTimer.cases.txt` tests both.
 */
export type TimerEvent =
  | { type: 'right' | 'wrong' | 'skip' | 'reading' | 'problem' | 'pause' | 'resume'; at: number }
  | { type: 'number'; at: number; number: number }
  | { type: 'section'; at: number; number: number; sectionId: string | null; sectionName: string | null };

export type TimerPress = Exclude<TimerEvent['type'], 'number' | 'section'>;

export interface ProblemTimer {
  kind: 'stem';
  userId: string;
  /** The title of the resource. The notification shows it. */
  title: string;
  resourceId: string | null;
  sectionId: string | null;
  sectionName: string | null;
  topicId: string | null;
  /** The number of the first problem. */
  number: number;
  startedAt: number;
  events: TimerEvent[];
}

export interface TimedProblem {
  number: number;
  sectionId: string | null;
  sectionName: string | null;
  result: AttemptResult;
  ms: number;
}

export interface TimerView {
  /** The problem on the screen, or the one that comes after the reading. */
  number: number;
  sectionId: string | null;
  sectionName: string | null;
  isReading: boolean;
  isPaused: boolean;
  /** The time of the problem on the screen. */
  problemMs: number;
  /** The time on the screen: of the problem, or of the reading that runs now. */
  shownMs: number;
  readingMs: number;
  /** The time of problems without a result. */
  skippedMs: number;
  totalMs: number;
  problems: TimedProblem[];
  lastPressAt: number;
}

/** The timer for its target, with the numbers of now. */
export const targetSource = (timer: ProblemTimer, { totalMs, problems }: TimerView): TargetSource => ({
  session: `timer:${timer.startedAt}`,
  amounts: { minutes: totalMs / 60_000, exercises: problems.length },
});

export const problemName = ({ resourceId }: ProblemTimer, number: number) =>
  `${resourceId ? 'Exercise' : 'Problem'} ${number}`;

/** A second press within this time is a mistake. */
const DOUBLE_MS = 1000;
const FORGOTTEN_MS = 6 * 60 * 60 * 1000;
/** A problem that started a moment before the end gets no row. */
const STARTED_MS = 10_000;

export function readTimer(timer: ProblemTimer, now: number): TimerView {
  const view: TimerView = {
    number: timer.number,
    sectionId: timer.sectionId,
    sectionName: timer.sectionName,
    isReading: false,
    isPaused: false,
    problemMs: 0,
    shownMs: 0,
    readingMs: 0,
    skippedMs: 0,
    totalMs: 0,
    problems: [],
    lastPressAt: timer.startedAt,
  };
  let last = timer.startedAt;
  let readingBefore = 0;
  // The clock of the device can go back.
  const passTo = (at: number) => {
    const ms = view.isPaused ? 0 : Math.max(0, at - last);
    last = Math.max(last, at);
    view.totalMs += ms;
    if (view.isReading) view.readingMs += ms;
    else view.problemMs += ms;
  };
  for (const event of timer.events) {
    passTo(event.at);
    view.lastPressAt = event.at;
    switch (event.type) {
      case 'right':
      case 'wrong': {
        const { number, sectionId, sectionName, problemMs: ms } = view;
        view.problems.push({ number, sectionId, sectionName, result: event.type, ms });
        view.number += 1;
        view.problemMs = 0;
        break;
      }
      case 'skip':
        view.skippedMs += view.problemMs;
        view.problemMs = 0;
        view.number += 1;
        break;
      case 'reading':
        view.isReading = true;
        readingBefore = view.readingMs;
        break;
      case 'problem':
        view.isReading = false;
        break;
      case 'pause':
        view.isPaused = true;
        break;
      case 'resume':
        view.isPaused = false;
        break;
      case 'number':
        view.number = event.number;
        break;
      case 'section':
        view.number = event.number;
        view.sectionId = event.sectionId;
        view.sectionName = event.sectionName;
        break;
    }
  }
  passTo(now);
  view.shownMs = view.isReading ? view.readingMs - readingBefore : view.problemMs;
  return view;
}

const isResult = (type: TimerEvent['type']) => type === 'right' || type === 'wrong';

/** Adds a press. A press that does not fit the state changes nothing. */
export function press(timer: ProblemTimer, type: TimerPress, at: number): ProblemTimer {
  const { isReading, isPaused } = readTimer(timer, at);
  const last = timer.events[timer.events.length - 1];
  if (isResult(type) && last && isResult(last.type) && at - last.at < DOUBLE_MS) return timer;
  const fits = {
    right: !isReading,
    wrong: !isReading,
    skip: !isReading,
    reading: !isReading,
    problem: isReading,
    pause: !isPaused,
    resume: isPaused,
  }[type];
  return fits ? { ...timer, events: [...timer.events, { type, at }] } : timer;
}

/** The start of the run that goes on now, or of the last one. */
export const runStart = (timer: ProblemTimer) =>
  timer.events.reduce((found, event) => (event.type === 'resume' ? event.at : found), timer.startedAt);

/** The moment of the pause that runs now. */
export function pausedSince({ events }: ProblemTimer) {
  const last = events[events.length - 1];
  return last?.type === 'pause' ? last.at : null;
}

/** Continues a timer as if its last pause never came. */
export const withoutPause = (timer: ProblemTimer): ProblemTimer =>
  pausedSince(timer) === null ? timer : { ...timer, events: timer.events.slice(0, -1) };

/** Pauses the timer at the start of a break, or at a press after it. A run that started after it stays. */
export function pauseAt(timer: ProblemTimer, at: number): ProblemTimer {
  const { isPaused, lastPressAt } = readTimer(timer, timer.startedAt);
  if (isPaused || runStart(timer) > at) return timer;
  return { ...timer, events: [...timer.events, { type: 'pause', at: Math.max(at, lastPressAt) }] };
}

/** Continues a timer that the break at `at` paused. */
export function resumeAt(timer: ProblemTimer, at: number, now: number): ProblemTimer {
  const last = timer.events[timer.events.length - 1];
  return last?.type === 'pause' && last.at >= at ? press(timer, 'resume', now) : timer;
}

export const setNumber = (timer: ProblemTimer, number: number, at: number): ProblemTimer => ({
  ...timer,
  events: [...timer.events, { type: 'number', at, number }],
});

export const setSection = (
  timer: ProblemTimer,
  section: { sectionId: string | null; sectionName: string | null; number: number },
  at: number,
): ProblemTimer => ({ ...timer, events: [...timer.events, { type: 'section', at, ...section }] });

const UNDOABLE: TimerEvent['type'][] = ['right', 'wrong', 'skip', 'reading', 'problem'];

const undoIndex = ({ events }: ProblemTimer) =>
  events.reduce((found, event, index) => (UNDOABLE.includes(event.type) ? index : found), -1);

export const canUndo = (timer: ProblemTimer) => undoIndex(timer) >= 0;

/**
 * Takes the last press back. The time after it joins the time before it. A later number or section
 * belongs to the problem that goes, and a later pause stays.
 */
export function undoPress(timer: ProblemTimer): ProblemTimer {
  const place = undoIndex(timer);
  if (place < 0) return timer;
  return {
    ...timer,
    events: timer.events.filter(
      ({ type }, index) => index < place || (index > place && type !== 'number' && type !== 'section'),
    ),
  };
}

export const isForgotten = ({ isPaused, lastPressAt }: TimerView, now: number) =>
  !isPaused && now - lastPressAt > FORGOTTEN_MS;

/** The first and the last moment of the study. The end is the pause of a paused timer. */
export function timesOfTimer(timer: ProblemTimer, now: number): Required<LogTimes> {
  const isPaused = readTimer(timer, now).isPaused;
  const pause = timer.events.reduce((found, event) => (event.type === 'pause' ? event.at : found), now);
  const text = (at: number) => new Date(at).toISOString();
  return { startedAt: text(timer.startedAt), endedAt: text(Math.max(timer.startedAt, isPaused ? pause : now)) };
}

/** Ends the time at the last press, for a timer that the user forgot. */
export function cutAtLastPress(timer: ProblemTimer): ProblemTimer {
  const { lastPressAt } = readTimer(timer, timer.startedAt);
  return { ...timer, events: [...timer.events, { type: 'pause', at: lastPressAt }] };
}

/** The number after the last one of a section, also of this session. */
export function nextNumber(
  resource: StemResourceDetail | null,
  sectionId: string | null,
  timer?: ProblemTimer,
): number {
  const section = resource?.sections.find((other) => other._id === sectionId);
  const own = timer ? readTimer(timer, timer.startedAt).problems.filter((problem) => problem.sectionId === sectionId) : [];
  return Math.max((section ?? resource)?.exercises.lastNumber ?? 0, ...own.map((problem) => problem.number)) + 1;
}

const secondsOf = (ms: number) => Math.round(ms / 1000);

/**
 * Fills the log form from a paused timer: one row for each problem, and the time of the session.
 * Without its resource, which the user deleted, a text says where each problem is.
 */
export function formOfTimer(timer: ProblemTimer, blank: LogForm, resource: StemResourceDetail | null): LogForm {
  const view = readTimer(timer, timer.startedAt);
  const problems: (Omit<TimedProblem, 'result'> & { result: AttemptResult | null })[] = [...view.problems];
  if (!view.isReading && view.problemMs >= STARTED_MS)
    problems.push({
      number: view.number, sectionId: view.sectionId, sectionName: view.sectionName, result: null, ms: view.problemMs,
    });

  const isGone = Boolean(timer.resourceId) && !resource;
  const hasNumbers = Boolean(resource);
  const sectionOf = (problem: { sectionId: string | null }) => (isGone ? null : problem.sectionId);
  const groups = [...new Set(problems.map(sectionOf))].map((sectionId) =>
    timer.topicId
      ? { id: `${timer.topicId}/${sectionId ?? ''}`, topic: timer.topicId, sectionId, from: '' }
      : groupOfSection(sectionId, [], resource),
  );
  const rows = problems.map((problem, index) => {
    const seconds = secondsOf(problem.ms);
    return {
      key: `timer-${index}`,
      group: groups.find((group) => group.sectionId === sectionOf(problem))!.id,
      offset: index,
      number: hasNumbers ? String(problem.number) : null,
      ...(hasNumbers ? { timed: String(problem.number) } : {}),
      text: isGone ? [timer.title, problem.sectionName, `exercise ${problem.number}`].filter(Boolean).join(', ') : '', result: problem.result, cause: null, difficulty: null, topics: null, shares: null, unsure: null, note: null, problem: null, photos: [],
      timeMinutes: String(Math.floor(seconds / 60)),
      timeSeconds: String(seconds % 60),
    };
  });
  const sections = [view.sectionId, timer.sectionId, ...problems.map((problem) => problem.sectionId)];
  const extraSeconds = Math.max(0, secondsOf(view.totalMs) - problems.reduce((sum, { ms }) => sum + secondsOf(ms), 0));
  const minutes = Math.max(1, Math.round(view.totalMs / 60_000));
  return {
    ...blank,
    resourceId: isGone ? null : timer.resourceId,
    sections: isGone ? [] : [...new Set(sections.filter((id): id is string => id !== null))],
    topics: timer.topicId ? [timer.topicId] : [],
    hours: minutes >= 60 ? String(Math.floor(minutes / 60)) : '',
    minutes: String(minutes % 60),
    extraSeconds,
    groups,
    rows,
  };
}

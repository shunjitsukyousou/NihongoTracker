import { create } from 'zustand';
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware';
import type { QuizAnswer, QuizReportInput } from '../api/quizApi';
import { newOperationId } from '../utils/operationId';
import type { QuizOrigin, StartCommand } from './commands';
import {
  answered,
  currentCard,
  isOver,
  lastMissed,
  pausedForBreak,
  pausedRun,
  reportOf,
  resumedRun,
  rightCount,
  settled,
  withProblem,
  withRight,
  type Outcome,
  type QuizRun,
} from './run';

export type QuizMessage = { id: string } & (
  | { kind: 'user'; text: string }
  | { kind: 'note'; text: string }
  | { kind: 'list' }
  | { kind: 'help' }
  /** The conquests that are not finished. */
  | { kind: 'conquests' }
  | { kind: 'question'; deckId: string; title: string; instructions: string; question: string; options?: string[]; passage?: string; number: number; total: number }
  /** `showsQuiz` names the quiz, which a review hides in the question. */
  | { kind: 'result'; deckId: string; outcome: Outcome; answer: string; note: string; right: number; done: number; isCorrected?: boolean; showsQuiz?: boolean; isReported?: boolean }
  /** The ID of the message is also the key of the save. */
  | { kind: 'report'; report: QuizReportInput; state: 'saving' | 'saved' | 'failed' }
  /** Comes after the report of a quiz that started from the STEM map. */
  | ({ kind: 'return' } & QuizOrigin)
);

type NewMessage = QuizMessage extends infer Message ? (Message extends unknown ? Omit<Message, 'id'> & { id?: string } : never) : never;

/** The chat keeps the newest messages of a channel. The reports are on the server. */
const MAX_MESSAGES = 150;

interface QuizState {
  chats: Record<string, QuizMessage[]>;
  run: QuizRun | null;
  /** The command of the last quiz of each channel, for `!again`. */
  lastStarts: Record<string, StartCommand>;
}

/**
 * Each tab has its own chats in sessionStorage. The newest ones are also in localStorage, because the desktop
 * app starts each time with an empty sessionStorage.
 */
function chatStorage(): StateStorage {
  const [tab, app] = [sessionStorage, localStorage];
  return {
    getItem: (name) => tab.getItem(name) ?? app.getItem(name),
    setItem: (name, value) => [tab, app].forEach((storage) => storage.setItem(name, value)),
    removeItem: (name) => [tab, app].forEach((storage) => storage.removeItem(name)),
  };
}

/** The chats and the running quiz of this window. They survive another page, a reload, and a restart of the app. */
export const useQuizStore = create<QuizState>()(
  persist((): QuizState => ({ chats: {}, run: null, lastStarts: {} }), {
    name: 'quizChats',
    storage: createJSONStorage(chatStorage),
    merge: (saved, empty) => {
      const { chats = {}, run = null, lastStarts = {} } = (saved ?? {}) as Partial<QuizState>;
      // A reload stopped a save, and the time until now is no study.
      const read = (message: QuizMessage): QuizMessage =>
        message.kind === 'report' && message.state === 'saving' ? { ...message, state: 'failed' } : message;
      return {
        ...empty,
        chats: Object.fromEntries(Object.entries(chats).map(([channel, chat]) => [channel, chat.map(read)])),
        run: run && { ...run, since: null },
        lastStarts,
      };
    },
  }),
);

const withMessages = ({ chats }: QuizState, channel: string, messages: NewMessage[]) => {
  const added = messages.map((message) => ({ id: newOperationId(), ...message }) as QuizMessage);
  return { ...chats, [channel]: [...(chats[channel] ?? []), ...added].slice(-MAX_MESSAGES) };
};

export const say = (channel: string, ...messages: NewMessage[]) =>
  useQuizStore.setState((state) => ({ chats: withMessages(state, channel, messages) }));

const PREFIX = { practice: '', review: '', learn: '', test: 'Test: ', conquest: 'Conquest: ' } as const;

/** The question on the screen, or the report when the quiz is over. */
function nextMessages(run: QuizRun, now: number): NewMessage[] {
  const card = currentCard(run);
  if (card && !run.isStopping && !isOver(run)) {
    const { cards, answers } = run;
    const title = `${PREFIX[run.mode ?? 'practice']}${run.title}`;
    const { instructions = '' } = card;
    return [
      { kind: 'question', deckId: card.deckId, title, instructions, question: card.question, options: card.options, passage: card.passage, number: answers.length + 1, total: cards.length },
    ];
  }
  return [
    { kind: 'report', id: run.id, report: reportOf(run, now), state: 'saving' },
    ...(run.origin ? [{ kind: 'return' as const, ...run.origin }] : []),
  ];
}

const isEnd = (messages: NewMessage[]) => messages.every(({ kind }) => kind !== 'question');

export function beginRun(run: QuizRun, now = Date.now()) {
  useQuizStore.setState((state) => ({ run, chats: withMessages(state, run.channel, nextMessages(run, now)) }));
}

/** Keeps the command of a quiz that started. A repeat of a conquest goes on with it and does not restart it. */
export const keepStart = (channel: string, { kind, names, count, mode, isHardcore, origin }: StartCommand) =>
  useQuizStore.setState(({ lastStarts }) => ({ lastStarts: { ...lastStarts, [channel]: { kind, names, count, mode, isHardcore, ...(origin && { origin }) } } }));

/** Adds the result and the next question in one step, so there is no wait between them. */
function finishQuestion(state: QuizState, run: QuizRun, outcome: Outcome, now: number, before: NewMessage[] = []): QuizState {
  const last = run.answers[run.answers.length - 1];
  const next = nextMessages(run, now);
  const result: NewMessage = {
    kind: 'result', deckId: last.deckId, outcome, answer: last.answer, note: last.note, right: rightCount(run.answers), done: run.answers.length,
    ...(run.mode === 'review' && { showsQuiz: true }),
  };
  return { ...state, run: isEnd(next) ? null : run, chats: withMessages(state, run.channel, [...before, result, ...next]) };
}

/** Changes a run after an answer, such as more questions. It comes from the page, which has the generators. */
export type Extend = (run: QuizRun) => QuizRun;
const asItIs: Extend = (run) => run;

export function answerQuestion(text: string, now = Date.now(), extend = asItIs) {
  useQuizStore.setState((state) => {
    if (!state.run) return state;
    const typed: NewMessage = { kind: 'user', text };
    const { run, isRight } = answered(state.run, text, now);
    if (run.answers.length > state.run.answers.length) return finishQuestion(state, extend(run), isRight ? 'right' : 'wrong', now, [typed]);
    return { run, chats: withMessages(state, run.channel, [typed]) };
  });
}

export function endQuestion(outcome: Exclude<Outcome, 'right' | 'wrong'>, now = Date.now(), extend = asItIs) {
  useQuizStore.setState((state) =>
    state.run ? finishQuestion(state, extend(settled(state.run, outcome, now)), outcome, now) : state,
  );
}

/** Ends the quiz after the question on the screen, which the owner can still answer. */
export const stopAfterQuestion = () =>
  useQuizStore.setState(({ run }) => (run ? { run: { ...run, isStopping: true } } : {}));

/** The time counts only while the question is on the screen. */
export function setRunVisible(isVisible: boolean, now = Date.now()) {
  useQuizStore.setState((state) => {
    if (!state.run) return state;
    const run = isVisible ? resumedRun(state.run, now) : pausedRun(state.run, now);
    return run === state.run ? state : { run };
  });
}

export function pauseRunForBreak(at: number) {
  useQuizStore.setState(({ run }) => (run ? { run: pausedForBreak(run, at) } : {}));
}

/**
 * Counts the last missed question as right: the one of the running quiz, or of the last report in the
 * chat. The scores that the chat shows for this quiz change with it. Gives null when nothing is missed.
 */
export function countLastAsRight(channel: string): { answer: QuizAnswer; reportId: string | null } | null {
  const { chats, run } = useQuizStore.getState();
  const chat = chats[channel] ?? [];
  const isRunning = run?.channel === channel;
  const end = isRunning ? chat.length : chat.map(({ kind }) => kind).lastIndexOf('report');
  const report = chat[end];
  const answers = isRunning ? run.answers : report?.kind === 'report' ? report.report.answers : [];
  const start = chat.slice(0, Math.max(0, end)).map(({ kind }) => kind).lastIndexOf('report') + 1;
  const place = lastMissed(answers);
  if (place < 0) return null;
  const corrected = withRight(answers, place);
  const messages = chat.map((message, index): QuizMessage => {
    if (index === end && message.kind === 'report') return { ...message, report: { ...message.report, answers: corrected } };
    if (index < start || index > end || message.kind !== 'result' || message.done <= place) return message;
    return { ...message, right: message.right + 1, isCorrected: message.isCorrected || message.done === place + 1 };
  });
  useQuizStore.setState({ chats: { ...chats, [channel]: messages }, ...(isRunning && { run: { ...run, answers: corrected } }) });
  return { answer: answers[place], reportId: isRunning ? null : report.id };
}

/**
 * Reports the question of a result in the chat as wrong, so its answer does not count. Gives the ID of the
 * report to save again, or null while the quiz runs.
 */
export function reportResult(channel: string, messageId: string, text: string): string | null {
  const { chats, run } = useQuizStore.getState();
  const chat = chats[channel] ?? [];
  const at = chat.findIndex(({ id }) => id === messageId);
  const result = chat[at];
  if (result?.kind !== 'result') return null;
  const place = result.done - 1;
  const report = chat.slice(at).find(({ kind }) => kind === 'report');
  const messages = chat.map((message): QuizMessage => {
    if (message === result) return { ...result, isReported: true };
    return message === report && message.kind === 'report'
      ? { ...message, report: { ...message.report, answers: withProblem(message.report.answers, place, text) } }
      : message;
  });
  const isRunning = !report && run?.channel === channel;
  useQuizStore.setState({ chats: { ...chats, [channel]: messages }, ...(isRunning && { run: { ...run, answers: withProblem(run.answers, place, text) } }) });
  return report?.id ?? null;
}

export const setReportState = (channel: string, id: string, reportState: 'saving' | 'saved' | 'failed') =>
  useQuizStore.setState(({ chats }) => ({
    chats: {
      ...chats,
      [channel]: (chats[channel] ?? []).map((message) =>
        message.id === id && message.kind === 'report' ? { ...message, state: reportState } : message,
      ),
    },
  }));

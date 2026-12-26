import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { QuizReportInput } from '../api/quizApi';
import { newOperationId } from '../utils/operationId';
import {
  answered,
  currentCard,
  isOver,
  pausedRun,
  reportOf,
  resumedRun,
  rightCount,
  settled,
  type Outcome,
  type QuizRun,
} from './run';

export type QuizMessage = { id: string } & (
  | { kind: 'user'; text: string }
  | { kind: 'note'; text: string }
  | { kind: 'list' }
  | { kind: 'question'; title: string; instructions: string; question: string; number: number; total: number }
  | { kind: 'result'; outcome: Outcome; answer: string; note: string; right: number; done: number }
  /** The ID of the message is also the key of the save. */
  | { kind: 'report'; report: QuizReportInput; state: 'saving' | 'saved' | 'failed' }
);

type NewMessage = QuizMessage extends infer Message ? (Message extends unknown ? Omit<Message, 'id'> & { id?: string } : never) : never;

/** The chat keeps the newest messages of a channel. The reports are on the server. */
const MAX_MESSAGES = 150;

interface QuizState {
  chats: Record<string, QuizMessage[]>;
  run: QuizRun | null;
}

/** The chats and the running quiz of this window. They survive another page and a reload. */
export const useQuizStore = create<QuizState>()(
  persist((): QuizState => ({ chats: {}, run: null }), {
    name: 'quizChats',
    storage: createJSONStorage(() => sessionStorage),
    merge: (saved, empty) => {
      const { chats = {}, run = null } = (saved ?? {}) as Partial<QuizState>;
      // A reload stopped a save, and the time until now is no study.
      const read = (message: QuizMessage): QuizMessage =>
        message.kind === 'report' && message.state === 'saving' ? { ...message, state: 'failed' } : message;
      return {
        ...empty,
        chats: Object.fromEntries(Object.entries(chats).map(([channel, chat]) => [channel, chat.map(read)])),
        run: run && { ...run, since: null },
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

/** The question on the screen, or the report when the quiz is over. */
function nextMessages(run: QuizRun, now: number, isStopped = false): NewMessage[] {
  const card = currentCard(run);
  if (card && !isStopped && !isOver(run)) {
    const { title, instructions, cards, answers } = run;
    return [
      { kind: 'question', title, instructions, question: card.question, number: answers.length + 1, total: cards.length },
    ];
  }
  if (!run.answers.length) return [{ kind: 'note', text: 'Quiz stopped.' }];
  return [{ kind: 'report', id: run.id, report: reportOf(run, now), state: 'saving' }];
}

const isEnd = (messages: NewMessage[]) => messages.every(({ kind }) => kind !== 'question');

export function beginRun(run: QuizRun, now = Date.now()) {
  useQuizStore.setState((state) => ({ run, chats: withMessages(state, run.channel, nextMessages(run, now)) }));
}

/** Adds the result and the next question in one step, so there is no wait between them. */
function finishQuestion(state: QuizState, run: QuizRun, outcome: Outcome, now: number, before: NewMessage[] = []): QuizState {
  const last = run.answers[run.answers.length - 1];
  const next = nextMessages(run, now);
  const result: NewMessage = {
    kind: 'result', outcome, answer: last.answer, note: last.note, right: rightCount(run.answers), done: run.answers.length,
  };
  return { run: isEnd(next) ? null : run, chats: withMessages(state, run.channel, [...before, result, ...next]) };
}

export function answerQuestion(text: string, now = Date.now()) {
  useQuizStore.setState((state) => {
    if (!state.run) return state;
    const typed: NewMessage = { kind: 'user', text };
    const { run, isRight } = answered(state.run, text, now);
    if (isRight) return finishQuestion(state, run, 'right', now, [typed]);
    return { run, chats: withMessages(state, run.channel, [typed]) };
  });
}

export function endQuestion(outcome: Exclude<Outcome, 'right'>, now = Date.now()) {
  useQuizStore.setState((state) =>
    state.run ? finishQuestion(state, settled(state.run, outcome, now), outcome, now) : state,
  );
}

export function stopRun(now = Date.now()) {
  useQuizStore.setState((state) =>
    state.run ? { run: null, chats: withMessages(state, state.run.channel, nextMessages(state.run, now, true)) } : state,
  );
}

/** The time counts only while the question is on the screen. */
export function setRunVisible(isVisible: boolean, now = Date.now()) {
  useQuizStore.setState((state) => {
    if (!state.run) return state;
    const run = isVisible ? resumedRun(state.run, now) : pausedRun(state.run, now);
    return run === state.run ? state : { run };
  });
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

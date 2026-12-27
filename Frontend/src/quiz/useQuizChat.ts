import { useCallback, useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  addQuizReportFn,
  getQuizDeckFn,
  getQuizMistakesFn,
  quizKeys,
  type QuizDeck,
  type QuizReportInput,
} from '../api/quizApi';
import { getApiErrorMessage } from '../utils/apiError';
import { newOperationId } from '../utils/operationId';
import { isRight } from './answers';
import type { QuizChannel } from './channels';
import { MISTAKES, readCommand, readOrder } from './commands';
import { currentCard, pickCards, QUESTION_MS, questionMs, startRun, type RunCard } from './run';
import {
  answerQuestion,
  beginRun,
  endQuestion,
  say,
  setReportState,
  setRunVisible,
  useQuizStore,
  type QuizMessage,
} from './store';

/** The server takes no longer title. */
const MAX_TITLE = 60;

const NO_MESSAGES: QuizMessage[] = [];

function usePageVisible() {
  const [isVisible, setIsVisible] = useState(document.visibilityState === 'visible');
  useEffect(() => {
    const update = () => setIsVisible(document.visibilityState === 'visible');
    document.addEventListener('visibilitychange', update);
    return () => document.removeEventListener('visibilitychange', update);
  }, []);
  return isVisible;
}

interface ChatOptions {
  channel: QuizChannel;
  decks: QuizDeck[];
  /** Whether the chat is the open tab. */
  isOpen: boolean;
  onOpen: (tab: 'reports' | 'mistakes') => void;
}

/** The chat of one channel: what the owner sends, and what the bot does with it. */
export function useQuizChat({ channel, decks, isOpen, onOpen }: ChatOptions) {
  const queryClient = useQueryClient();
  const messages = useQuizStore((state) => state.chats[channel.id]) ?? NO_MESSAGES;
  const anyRun = useQuizStore((state) => state.run);
  const run = anyRun?.channel === channel.id ? anyRun : null;
  const [isLoading, setIsLoading] = useState(false);
  const isPageVisible = usePageVisible();
  const isRunning = run !== null;
  const isVisible = isRunning && isOpen && isPageVisible;

  useEffect(() => {
    if (!isVisible) return undefined;
    setRunVisible(true);
    return () => setRunVisible(false);
  }, [isVisible]);

  useEffect(() => {
    if (!run || run.since === null) return undefined;
    const timer = window.setTimeout(() => endQuestion('timeout'), QUESTION_MS - questionMs(run, Date.now()));
    return () => window.clearTimeout(timer);
  }, [run]);

  const save = useCallback(
    async (id: string, report: QuizReportInput) => {
      setReportState(report.channel, id, 'saving');
      try {
        await addQuizReportFn(report, id);
        setReportState(report.channel, id, 'saved');
        void queryClient.invalidateQueries({ queryKey: quizKeys.results });
      } catch {
        setReportState(report.channel, id, 'failed');
      }
    },
    [queryClient],
  );

  /** Saves the report when the last action ended the quiz. */
  const saveNewReport = useCallback(
    (id: string | undefined) => {
      const message = useQuizStore.getState().chats[channel.id]?.find((entry) => entry.id === id);
      if (message?.kind === 'report') void save(message.id, message.report);
    },
    [channel.id, save],
  );

  // The end of the time also ends a quiz, so look at the run and not at the messages that were sent.
  useEffect(() => {
    if (!run) return undefined;
    const { id } = run;
    return useQuizStore.subscribe((state, before) => {
      if (before.run?.id === id && state.run?.id !== id) saveNewReport(id);
    });
  }, [run, saveNewReport]);

  const note = (text: string) => say(channel.id, { kind: 'note', text });

  const start = async (name: string, count: number | null) => {
    if (useQuizStore.getState().run) return note('A quiz is running already. Type stop in its channel to end it.');
    const deck = decks.find((entry) => entry.channel === channel.id && entry.name === name);
    if (!deck && name !== MISTAKES) return note(`#${channel.name} has no quiz with the name ${name}. Type !quiz for the list.`);
    setIsLoading(true);
    try {
      let quiz = { title: `Mistakes in #${channel.name}`.slice(0, MAX_TITLE), instructions: '' };
      let cards: RunCard[];
      if (deck) {
        const full = await getQuizDeckFn(deck._id);
        quiz = full;
        cards = pickCards(full.cards, count).map((card) => ({ ...card, deckId: full._id }));
      } else {
        // The list has the most missed cards first, so the number takes them before the mix.
        const missed = await getQuizMistakesFn(channel.id);
        cards = pickCards(missed.slice(0, count ?? missed.length), null).map(
          ({ question, answers, note: text, deckId }) => ({ question, answers, note: text, deckId }),
        );
        if (!cards.length) return note(`No mistakes in #${channel.name}.`);
      }
      // Another press can start a quiz while the cards load.
      if (useQuizStore.getState().run) return undefined;
      const { title, instructions } = quiz;
      beginRun(startRun({ id: newOperationId(), channel: channel.id, title, instructions, rule: channel.rule, cards }, Date.now()));
    } catch (error) {
      note(getApiErrorMessage(error));
    } finally {
      setIsLoading(false);
    }
    return undefined;
  };

  const send = (input: string) => {
    const text = input.trim();
    if (!text) return;
    const card = run && currentCard(run);
    if (run && card) {
      // An order can also be the answer, as s for seconds.
      if (isRight(text, card.answers, run.rule)) return answerQuestion(text);
      const order = readOrder(text);
      if (order) say(channel.id, { kind: 'user', text });
      if (order === 'skip') return endQuestion('skipped');
      if (order === 'stop') return endQuestion('stopped');
    }
    const command = readCommand(text);
    if (!command) {
      if (run) return answerQuestion(text);
      say(channel.id, { kind: 'user', text });
      return note('No quiz is running. Type !quiz for the list.');
    }
    say(channel.id, { kind: 'user', text });
    if (command.kind === 'list') return say(channel.id, { kind: 'list' });
    if (command.kind === 'start') return void start(command.name, command.count);
    if (command.kind === 'unknown') return note(`I do not know ${command.text}. Try !quiz, !mistakes, or !reports.`);
    return onOpen(command.kind);
  };

  return { messages, run, isLoading, send, retry: save };
}

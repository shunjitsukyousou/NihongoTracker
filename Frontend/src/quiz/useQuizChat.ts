import { useCallback, useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  addQuizReportFn,
  countAsRightFn,
  getConquestFn,
  getConquestsFn,
  getQuizCardsFn,
  getQuizMistakesFn,
  getQuizReviewsFn,
  getQuizTestsFn,
  quizKeys,
  setQuizProblemFn,
  type QuizReportInput,
} from '../api/quizApi';
import { useDateFormatting } from '../hooks/useDateFormatting';
import { getApiErrorMessage } from '../utils/apiError';
import { newOperationId } from '../utils/operationId';
import { isCardRight } from './answers';
import type { QuizChannel } from './channels';
import { MISTAKES, readCommand, readOrder, type QuizOrigin, type StartCommand } from './commands';
import type { DeckIndex, DeckNode } from './deckTree';
import { useHardcore } from './hardcore';
import { bankCards, problemOfMistake, readMistakes, withTitles } from './generators';
import { examOf, examQuizzes } from './mockPaper';
import { nextNew } from './plan';
import { lessonsOf, newLessons } from './lessons';
import { usePageVisible } from '../hooks/usePageVisible';
import { useToday } from '../hooks/useToday';
import { dueQuizzes } from './reviews';
import { askAgain, conquestQuestions, newQuestions, openBankCards, pickQuestions, reviewQuestions, withMissed } from './questions';
import { refreshResults } from './refresh';
import { useTimeLimit } from './timeLimit';
import { currentCard, limitMs, pickCards, questionMs, startRun, type ConquestRound, type RunCard } from './run';
import {
  answerQuestion,
  beginRun,
  countLastAsRight,
  endQuestion,
  keepStart,
  say,
  reportResult,
  setReportState,
  setRunVisible,
  stopAfterQuestion,
  useQuizStore,
  type QuizMessage,
} from './store';

/** The server takes no longer title. */
const MAX_TITLE = 60;

/** The title of a mix, such as "Square + Circle". */
function mixTitle(nodes: DeckNode[]) {
  const title = nodes.map(({ deck }) => deck.title).join(' + ');
  return title.length > MAX_TITLE ? `${title.slice(0, MAX_TITLE - 3)}...` : title;
}

const isSameSet = (a: string[], b: string[]) => a.length === new Set(b).size && a.every((item) => b.includes(item));

const NO_MESSAGES: QuizMessage[] = [];

interface ChatOptions {
  channel: QuizChannel;
  /** The quizzes of the channel. */
  index: DeckIndex;
  /** Whether the chat is the open tab. */
  isOpen: boolean;
  onOpen: (tab: 'reports' | 'mistakes') => void;
  /** Shows lessons. With `command`, they come before its quiz. */
  onLesson: (lessons: string[], deckIds: string[], command?: StartCommand) => void;
}

/** The chat of one channel: what the owner sends, and what the bot does with it. */
export function useQuizChat({ channel, index, isOpen, onOpen, onLesson }: ChatOptions) {
  const queryClient = useQueryClient();
  const { formatDateTime } = useDateFormatting();
  const { today } = useToday();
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
    const limit = limitMs(run);
    if (!Number.isFinite(limit)) return undefined;
    const timer = window.setTimeout(() => endQuestion('timeout', undefined, withMissed), limit - questionMs(run, Date.now()));
    return () => window.clearTimeout(timer);
  }, [run]);

  const save = useCallback(
    async (id: string, report: QuizReportInput) => {
      setReportState(report.channel, id, 'saving');
      try {
        const saved = await addQuizReportFn(report, id);
        // The same key gives the report of the first save, which does not have a later correction.
        const right = report.answers.flatMap((answer, place) => (answer.right && !saved.answers[place]?.right ? [place] : []));
        if (right.length) await countAsRightFn(saved._id, right);
        for (const [place, { problem }] of report.answers.entries()) {
          if (problem !== undefined && saved.answers[place]?.problem === undefined) await setQuizProblemFn(saved._id, { place, text: problem });
        }
        setReportState(report.channel, id, 'saved');
        void refreshResults(queryClient);
      } catch {
        setReportState(report.channel, id, 'failed');
      }
    },
    [queryClient],
  );

  /** Saves the report with this ID, when the chat has it. */
  const saveReport = useCallback(
    (id: string | undefined) => {
      const message = useQuizStore.getState().chats[channel.id]?.find((entry) => entry.id === id);
      if (message?.kind === 'report') void save(message.id, message.report);
    },
    [channel.id, save],
  );

  // The app can close before the save of a report. Its key is the same, so a second save changes nothing.
  useEffect(() => {
    for (const message of useQuizStore.getState().chats[channel.id] ?? []) {
      if (message.kind === 'report' && message.state === 'failed') void save(message.id, message.report);
    }
  }, [channel.id, save]);

  // The end of the time also ends a quiz, so look at the run and not at the messages that were sent.
  useEffect(() => {
    if (!run) return undefined;
    const { id } = run;
    return useQuizStore.subscribe((state, before) => {
      if (before.run?.id === id && state.run?.id !== id) saveReport(id);
    });
  }, [run, saveReport]);

  const note = (text: string) => say(channel.id, { kind: 'note', text });

  const start = async (command: StartCommand) => {
    const { names, count, mode, isRestart } = command;
    if (useQuizStore.getState().run) return note('A quiz is running already. Type stop in its channel to end it.');
    const isMistakes = names.length === 1 && names[0] === MISTAKES;
    let chosen = names.flatMap((name) => [...index.byId.values()].filter(({ deck }) => deck.name === name));
    const unknown = names.find((name) => !chosen.some(({ deck }) => deck.name === name));
    if (unknown && !isMistakes) {
      if (unknown === MISTAKES) return note('The mistakes cannot be part of a mix. Type !quiz mistakes for them.');
      return note(`#${channel.name} has no quiz with the name ${unknown}. Type !quiz for the list.`);
    }
    if (isMistakes && mode !== 'practice') return note(`The mistakes have no ${mode}. Type !quiz mistakes for them.`);
    if (mode === 'learn' && !examOf(channel.id)) return note(`#${channel.name} has no exam.`);
    setIsLoading(true);
    try {
      if (mode === 'learn') {
        const next = nextNew(examQuizzes(channel.id, index), await getQuizReviewsFn()).slice(0, count ?? undefined);
        chosen = next.map((quiz) => index.byId.get(quiz)!);
        if (!chosen.length) return note(`You practiced every quiz for the exam in #${channel.name}.`);
      }
      const ids = chosen.map(({ deck }) => deck._id);
      if ((mode === 'practice' || mode === 'learn') && !command.isAfterLesson && lessonsOf(index, ids).length) {
        const answered = new Set((await getQuizReviewsFn()).map(({ deckId }) => deckId));
        const lessons = newLessons(index, ids, (id) => answered.has(id));
        if (lessons.length) return onLesson(lessons, ids, { ...command, isAfterLesson: true });
      }
      const ofChannel = isMistakes ? 'Mistakes' : mode === 'review' ? 'Review' : mode === 'learn' ? 'New quizzes' : null;
      const title = ofChannel ? `${ofChannel} in #${channel.name}`.slice(0, MAX_TITLE) : mixTitle(chosen);
      const id = newOperationId();
      let cards: RunCard[];
      let round: ConquestRound | undefined;
      // A quiz of the app is not on the server.
      const own = chosen.filter(({ deck }) => !deck.source).map(({ deck }) => deck._id);
      const generators = [...new Set(chosen.flatMap((node) => node.generators))];
      const banks = [...new Set(chosen.flatMap((node) => node.banks))];
      if (mode === 'test') {
        const test = (await getQuizTestsFn(channel.id)).find(({ decks: tested }) => isSameSet(tested, ids));
        if (test?.nextAt) {
          return note(`The next test of ${title} can start on ${formatDateTime(test.nextAt)}. Until then, practice with !quiz ${names.join('+')}.`);
        }
      }
      if (mode === 'conquest') {
        const state = await getConquestFn(channel.id, ids, isRestart);
        const open = generators.filter((generator) => !state.generators.includes(generator));
        const openCards = [...state.cards, ...openBankCards(banks, state.generators)];
        const total = state.total + generators.length + openBankCards(banks, []).length;
        if (!total) return note(`${title} has no cards yet.`);
        cards = conquestQuestions(openCards, open, count);
        if (!cards.length) {
          return note(`You got every card of ${title} right at the first try. Type !quiz ${names.join('+')} conquest restart to start again.`);
        }
        round = { round: state.round ?? id, total, conquered: total - openCards.length - open.length };
      } else if (mode === 'learn') {
        cards = newQuestions(ids);
      } else if (mode === 'review') {
        const due = dueQuizzes(await getQuizReviewsFn(), today).filter(({ deckId }) => index.byId.has(deckId));
        cards = reviewQuestions(due, count);
        if (!cards.length) return note(`Nothing to review in #${channel.name} today.`);
      } else if (!isMistakes) {
        const saved = own.length ? await getQuizCardsFn(own) : [];
        cards = pickQuestions([...saved, ...banks.flatMap((bank) => bankCards(bank))], generators, count);
        if (!cards.length) return note(`${title} has no cards yet.`);
      } else {
        // The list has the most missed cards first, so the number takes them before the mix.
        const missed = readMistakes(await getQuizMistakesFn(channel.id));
        cards = withTitles(pickCards(missed.slice(0, count ?? missed.length), null).map(
          ({ question, answers, note: text, options, seconds, passage, deckId, instructions, generated, variant }) =>
            (generated && problemOfMistake({ deckId, variant })) || { question, answers, note: text, options, seconds, passage, deckId, instructions, variant },
        ));
        if (!cards.length) return note(`No mistakes in #${channel.name}.`);
      }
      // Another press can start a quiz while the cards load.
      if (useQuizStore.getState().run) return undefined;
      beginRun(startRun({
        id, channel: channel.id, title, rule: channel.rule, mode, decks: ids, conquest: round, cards,
        isUntimed: mode !== 'test' && !useTimeLimit.getState().hasLimit,
        isHardcore: command.isHardcore || useHardcore.getState().isHardcore,
        origin: command.origin,
      }, Date.now()));
      keepStart(channel.id, command);
    } catch (error) {
      note(getApiErrorMessage(error));
    } finally {
      setIsLoading(false);
    }
    return undefined;
  };

  const countAsRight = () => {
    const corrected = countLastAsRight(channel.id);
    if (!corrected) return note('No missed question to count as right.');
    const { answer, reportId } = corrected;
    note(`Counted as right: ${answer.answer}`);
    if (reportId) saveReport(reportId);
    return undefined;
  };

  const openLesson = (names: string[]) => {
    const last = [...messages].reverse().find((message) => message.kind === 'result');
    const named = [...index.byId.values()].filter(({ deck }) => names.includes(deck.name)).map(({ deck }) => deck._id);
    const ids = names.length ? named : last?.kind === 'result' ? [last.deckId] : [];
    const lessons = lessonsOf(index, ids);
    if (lessons.length) return onLesson(lessons, ids);
    return note(ids.length ? 'No lesson for this.' : 'Type !lesson and the name of a quiz.');
  };

  const again = () => {
    if (run?.mode === 'learn') return note('A missed quiz comes again by itself.');
    if (run?.mode === 'review') return note('A review asks a missed quiz again by itself.');
    if (run?.mode && run.mode !== 'practice') return note(`A ${run.mode} asks each question once.`);
    if (run?.isStopping) return note('The quiz ends after this question.');
    if (run) return askAgain() ? note('One more of this kind comes after this question.') : note('Answer a question first.');
    const last = useQuizStore.getState().lastStarts[channel.id];
    return last ? void start(last) : note('No quiz to repeat. Type !quiz for the list.');
  };

  // The list loads before its message, because the chat scrolls down only for a new message.
  const showConquests = async () => {
    try {
      await queryClient.fetchQuery({ queryKey: quizKeys.conquests(channel.id), queryFn: () => getConquestsFn(channel.id) });
      say(channel.id, { kind: 'conquests' });
    } catch (error) {
      note(getApiErrorMessage(error));
    }
  };

  /** `origin` is the page that sends the command of a quiz. */
  const send = (input: string, origin?: QuizOrigin) => {
    const text = input.trim();
    if (!text) return;
    const card = run && currentCard(run);
    if (run && card) {
      // An order can also be the answer, as s for seconds.
      if (isCardRight(text, card, run.rule)) return answerQuestion(text, undefined, withMissed);
      const order = readOrder(text);
      if (order) say(channel.id, { kind: 'user', text });
      if (order === 'skip') return endQuestion('skipped', undefined, withMissed);
      if (order === 'stop') {
        stopAfterQuestion();
        return note('The quiz ends after this question.');
      }
    }
    const command = readCommand(text);
    if (!command) {
      if (run) return answerQuestion(text, undefined, withMissed);
      say(channel.id, { kind: 'user', text });
      return note('No quiz is running. Type !quiz for the list.');
    }
    say(channel.id, { kind: 'user', text });
    if (command.kind === 'list') return say(channel.id, { kind: 'list' });
    if (command.kind === 'help') return say(channel.id, { kind: 'help' });
    if (command.kind === 'conquests') return void showConquests();
    if (command.kind === 'right') return countAsRight();
    if (command.kind === 'again') return again();
    if (command.kind === 'lesson') return openLesson(command.names);
    if (command.kind === 'start') return void start({ ...command, origin });
    if (command.kind === 'unknown') return note(`I do not know ${command.text}. Type !help for the commands.`);
    return onOpen(command.kind);
  };

  const reportProblem = (messageId: string, text: string) => {
    const reportId = reportResult(channel.id, messageId, text);
    if (reportId) saveReport(reportId);
  };

  return { messages, run, isLoading, send, reportProblem, start: (command: StartCommand) => void start(command), retry: save };
}

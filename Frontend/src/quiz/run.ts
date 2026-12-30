import type { QuizAnswer, QuizCard, QuizReportInput } from '../api/quizApi';
import { chosenOption, isCardRight, withLetter, type AnswerRule } from './answers';
import { makeProblems, withTitles } from './generators';

/** The time for one question of a card. A generated problem has a time of its own. */
export const QUESTION_MS = 16_000;
/** The quiz ends after this many questions in a row without any answer, because nobody is there. */
export const MAX_SILENT = 5;

/** A card can come from any deck of the channel, as in a mix, so it has the instructions of its deck. */
export type RunCard = QuizCard & { deckId: string; instructions?: string };

/** A running quiz. The question on the screen is the one after the last answer. */
export interface QuizRun {
  /** The key of its report. */
  id: string;
  channel: string;
  title: string;
  rule: AnswerRule;
  cards: RunCard[];
  answers: QuizAnswer[];
  startedAt: number;
  /** The time of the question before the last pause. */
  spentMs: number;
  /** The start of the time that runs now, or null in a pause. */
  since: number | null;
  /** The wrong answers to the question on the screen. */
  tries: number;
  typed: string;
}

export type Outcome = 'right' | 'wrong' | 'timeout' | 'skipped' | 'stopped';

/** `cards` in a random order, at most `count` of them. */
export function pickCards<T>(cards: T[], count: number | null, random = Math.random): T[] {
  const mixed = [...cards];
  for (let last = mixed.length - 1; last > 0; last -= 1) {
    const other = Math.floor(random() * (last + 1));
    [mixed[last], mixed[other]] = [mixed[other], mixed[last]];
  }
  return mixed.slice(0, count ?? mixed.length);
}

/** The problems of a run of generators without a number. Each quiz has at least one. */
const MIN_PROBLEMS = 10;

/** The questions of a run: the cards of own quizzes, and new problems of the quizzes of the app. */
export function pickQuestions(cards: RunCard[], generators: string[], count: number | null, random = Math.random): RunCard[] {
  // Without own cards, exactly the asked number, so that a short mix has each quiz equally often.
  const wanted = count && !cards.length ? count : Math.max(count ?? 0, generators.length, MIN_PROBLEMS);
  const picked = pickCards([...cards, ...makeProblems(generators, wanted, random)], count, random);
  const isMix = generators.length > 1 || cards.length > 0;
  return isMix ? withTitles(picked) : picked;
}

/** Asks the kind of the last question once more, after the question on the screen. Null before the first answer. */
export function withAgain(run: QuizRun): QuizRun | null {
  const place = run.answers.length;
  const last = run.cards[place - 1];
  if (!last) return null;
  const made = last.generated ? makeProblems([last.deckId], 1)[0] : last;
  const again = made && { ...made, instructions: last.instructions };
  return again ? { ...run, cards: [...run.cards.slice(0, place + 1), again, ...run.cards.slice(place + 1)] } : null;
}

export const startRun = (
  quiz: Pick<QuizRun, 'id' | 'channel' | 'title' | 'rule' | 'cards'>,
  now: number,
): QuizRun => ({ ...quiz, answers: [], startedAt: now, spentMs: 0, since: now, tries: 0, typed: '' });

export const currentCard = (run: QuizRun): RunCard | undefined => run.cards[run.answers.length];

const limitOf = (card: RunCard | undefined) => (card?.seconds ? card.seconds * 1000 : QUESTION_MS);

/** The time that the question on the screen has. */
export const limitMs = (run: QuizRun) => limitOf(currentCard(run));

export const questionMs = (run: QuizRun, now: number) =>
  Math.min(limitMs(run), run.spentMs + (run.since === null ? 0 : Math.max(0, now - run.since)));

export const pausedRun = (run: QuizRun, now: number): QuizRun =>
  run.since === null ? run : { ...run, spentMs: questionMs(run, now), since: null };

export const resumedRun = (run: QuizRun, now: number): QuizRun => (run.since === null ? { ...run, since: now } : run);

/** Ends the question on the screen. The time of the next one starts at the same moment. */
export function settled(run: QuizRun, outcome: Outcome, now: number): QuizRun {
  const card = currentCard(run);
  if (!card) return run;
  const answer: QuizAnswer = {
    deckId: card.deckId,
    question: card.question,
    answer: withLetter(card.answers[0], card.options),
    note: card.note,
    typed: withLetter(run.typed, card.options),
    right: outcome === 'right',
    tries: run.tries,
    seconds: Math.round(questionMs(run, now) / 100) / 10,
    ...(card.generated && { generated: true }),
  };
  return { ...run, answers: [...run.answers, answer], spentMs: 0, since: now, tries: 0, typed: '' };
}

/**
 * Reads one answer. A wrong one leaves the question on the screen until its time ends. With choices,
 * a wrong one ends the question, because the owner could try all of them.
 */
export function answered(run: QuizRun, typed: string, now: number): { run: QuizRun; isRight: boolean } {
  const card = currentCard(run);
  if (!card) return { run, isRight: false };
  const place = card.options ? chosenOption(typed, card.options, run.rule) : null;
  const tried = { ...run, typed: place === null ? typed : card.options![place], tries: run.tries + 1 };
  if (!isCardRight(typed, card, run.rule)) return { run: place === null ? tried : settled(tried, 'wrong', now), isRight: false };
  return { run: settled(tried, 'right', now), isRight: true };
}

export function isOver(run: QuizRun): boolean {
  if (!currentCard(run)) return true;
  const last = run.answers.slice(-MAX_SILENT);
  // A skipped question is an answer of somebody, and it ends before its time.
  const first = run.answers.length - last.length;
  return last.length === MAX_SILENT && last.every(({ tries, seconds }, place) => !tries && seconds * 1000 >= limitOf(run.cards[first + place]));
}

/** The place of the last missed answer, or -1. An empty answer to the question of a stop is no typo. */
export function lastMissed(answers: QuizAnswer[], isStopped = false): number {
  const asked = isStopped && !answers[answers.length - 1]?.tries ? answers.slice(0, -1) : answers;
  return asked.map(({ right }) => right).lastIndexOf(false);
}

export const withRight = (answers: QuizAnswer[], place: number) =>
  answers.map((answer, index) => (index === place ? { ...answer, right: true } : answer));

export const rightCount = (answers: QuizAnswer[]) => answers.filter(({ right }) => right).length;

export const totalSeconds = (answers: QuizAnswer[]) => answers.reduce((sum, { seconds }) => sum + seconds, 0);

/** The report has only the questions that ended. A stop ends the one on the screen as missed. */
export const reportOf = (run: QuizRun, now: number): QuizReportInput => ({
  channel: run.channel,
  title: run.title,
  startedAt: new Date(run.startedAt).toISOString(),
  endedAt: new Date(Math.max(now, run.startedAt)).toISOString(),
  answers: run.answers,
});

import type { QuizAnswer, QuizCard, QuizReportInput } from '../api/quizApi';
import { chosenOption, isCardRight, withLetter, type AnswerRule } from './answers';
import type { QuizMode } from './commands';
import { makeProblem, makeProblems, withTitles } from './generators';

/** The time for one question of a card. A generated problem has a time of its own. */
export const QUESTION_MS = 16_000;
/** The quiz ends after this many questions in a row without any answer, because nobody is there. */
export const MAX_SILENT = 5;
/** The part of the questions that a test needs, in percent. Server/src/quizzes.rs has the same one. */
export const PASS_MARK = 80;

/** A card can come from any deck of the channel, as in a mix, so it has the instructions of its deck. */
export type RunCard = QuizCard & { deckId: string; instructions?: string };

/** The state of a conquest before a run. */
export interface ConquestRound {
  /** The ID that the reports of this round share. */
  round: string;
  /** The cards that were right at the first try. */
  conquered: number;
  /** All cards of the quizzes. */
  total: number;
}

/** A running quiz. The question on the screen is the one after the last answer. */
export interface QuizRun {
  /** The key of its report. */
  id: string;
  channel: string;
  title: string;
  rule: AnswerRule;
  /** Missing in a practice. */
  mode?: QuizMode;
  /** The IDs of the chosen quizzes, which name a test and a conquest. */
  decks?: string[];
  conquest?: ConquestRound;
  cards: RunCard[];
  answers: QuizAnswer[];
  startedAt: number;
  /** The end of the last pause. */
  resumedAt?: number;
  /** The time of the question before the last pause. */
  spentMs: number;
  /** The start of the time that runs now, or null in a pause. */
  since: number | null;
  /** The wrong answers to the question on the screen. */
  tries: number;
  typed: string;
}

/** Only a test or a card with choices ends a question with a wrong answer. */
export type Outcome = 'right' | 'wrong' | 'timeout' | 'skipped' | 'stopped';

/** The cards with the same text are one group, in their order. Each other card is alone. */
function byPassage<T>(cards: T[]): T[][] {
  const groups = new Map<unknown, T[]>();
  for (const card of cards) {
    const key = (card as { passage?: string }).passage ?? card;
    const group = groups.get(key);
    if (group) group.push(card);
    else groups.set(key, [card]);
  }
  return [...groups.values()];
}

/** `cards` in a random order, at most `count` of them. The ones that share a text come one after another. */
export function pickCards<T>(cards: T[], count: number | null, random = Math.random): T[] {
  const mixed = byPassage(cards);
  for (let last = mixed.length - 1; last > 0; last -= 1) {
    const other = Math.floor(random() * (last + 1));
    [mixed[last], mixed[other]] = [mixed[other], mixed[last]];
  }
  return mixed.flat().slice(0, count ?? cards.length);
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

/** The questions of a conquest: the open cards, and one problem of each open quiz of the app. */
export function conquestQuestions(cards: RunCard[], generators: string[], count: number | null, random = Math.random): RunCard[] {
  const problems = generators.flatMap((id) => makeProblem(id, random) ?? []);
  return withTitles(pickCards([...cards, ...problems], count, random));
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
  quiz: Pick<QuizRun, 'id' | 'channel' | 'title' | 'rule' | 'mode' | 'decks' | 'conquest' | 'cards'>,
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

export const resumedRun = (run: QuizRun, now: number): QuizRun => (run.since === null ? { ...run, since: now, resumedAt: now } : run);

/** Pauses at the start of a break. A quiz that started or continued after it goes on. */
export const pausedForBreak = (run: QuizRun, at: number): QuizRun =>
  (run.resumedAt ?? run.startedAt) < at ? pausedRun(run, at) : run;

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
    ...(card.variant && { variant: card.variant }),
  };
  return { ...run, answers: [...run.answers, answer], spentMs: 0, since: now, tries: 0, typed: '' };
}

/**
 * Reads one answer. A wrong one leaves the question on the screen until its time ends. A test gives one
 * try, and so does a card with choices, because the owner could try all of them.
 */
export function answered(run: QuizRun, typed: string, now: number): { run: QuizRun; isRight: boolean } {
  const card = currentCard(run);
  if (!card) return { run, isRight: false };
  const place = card.options ? chosenOption(typed, card.options, run.rule) : null;
  // A text that is no choice is not a try, or it would keep the card in a conquest.
  if (card.options && place === null) return { run: { ...run, typed }, isRight: false };
  const tried = { ...run, typed: place === null ? typed : card.options![place], tries: run.tries + 1 };
  if (!isCardRight(typed, card, run.rule)) {
    return { run: card.options || run.mode === 'test' ? settled(tried, 'wrong', now) : tried, isRight: false };
  }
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
  ...(run.mode === 'test' && { kind: run.mode, decks: run.decks, total: run.cards.length }),
  ...(run.mode === 'conquest' && { kind: run.mode, decks: run.decks, ...run.conquest }),
});

/** The score of a report. Only a test has a pass mark, and it counts the questions after a stop as missed. */
export function scoreOf({ answers, kind, total }: QuizReportInput) {
  const right = rightCount(answers);
  const isTest = kind === 'test';
  const asked = (isTest && total) || answers.length;
  return {
    right,
    total: asked,
    percent: Math.round((right / asked) * 100),
    ...(isTest ? { isPassed: right * 100 >= asked * PASS_MARK } : {}),
  };
}

/** The cards of a conquest that are done after this report, or null for another kind of quiz. */
export function conquestOf({ kind, answers, conquered = 0, total = 0 }: QuizReportInput) {
  if (kind !== 'conquest') return null;
  const done = conquered + answers.filter(({ right, tries }) => right && tries === 1).length;
  return { done, total, isOver: done >= total };
}

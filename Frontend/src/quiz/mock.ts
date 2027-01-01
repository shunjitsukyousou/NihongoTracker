import type { QuizAnswer, QuizReportInput } from '../api/quizApi';
import { chosenOption, isCardRight, withLetter, type AnswerRule } from './answers';
import { counted, MAX_SECONDS, type RunCard } from './run';

/** A question of a mock exam, with what the owner did with it. */
export interface MockQuestion {
  card: RunCard;
  points: number;
  /** An empty text for no answer. With choices, it is the text of the choice. */
  typed: string;
  isFlagged: boolean;
  spentMs: number;
  /** The number in a real paper, when it is not the place here. */
  number?: number;
  /** The question and its choices are in the copy of the owner. Only its letters are here. */
  isSheet?: boolean;
}

/** An exam that runs. Its clock never stops, as in a real exam. */
export interface MockRun {
  /** The key of its report. */
  id: string;
  channel: string;
  rule: AnswerRule;
  startedAt: number;
  minutes: number;
  questions: MockQuestion[];
  /** The place of the question on the screen. */
  at: number;
  /** The moment since the question is on the screen, or null while the page is hidden. */
  since: number | null;
  /** The ID and the title of a real paper. */
  paper?: string;
  title?: string;
  /** The owner chose the answers of Math or Physics from A to D. */
  hasChoices?: boolean;
}

export type MockPaper = Pick<MockRun, 'minutes' | 'paper' | 'title' | 'hasChoices'> & { questions: Pick<MockQuestion, 'card' | 'points' | 'number' | 'isSheet'>[] };

export const startMock = (run: Pick<MockRun, 'id' | 'channel' | 'rule'>, { questions, ...paper }: MockPaper, now: number): MockRun => ({
  ...run,
  ...paper,
  startedAt: now,
  questions: questions.map((question) => ({ ...question, typed: '', isFlagged: false, spentMs: 0 })),
  at: 0,
  since: now,
});

export const deadlineOf = ({ startedAt, minutes }: MockRun) => startedAt + minutes * 60_000;

/** The number that the exam shows for the question at a place. */
export const numberAt = ({ questions }: MockRun, place: number) => questions[place].number ?? place + 1;

const isAnswered = ({ typed }: MockQuestion) => typed.trim() !== '';

export const answeredCount = ({ questions }: MockRun) => questions.filter(isAnswered).length;

const changed = (run: MockRun, change: Partial<MockQuestion>): MockRun => ({
  ...run,
  questions: run.questions.map((question, place) => (place === run.at ? { ...question, ...change } : question)),
});

/** Adds the time until now to the question on the screen. Nobody answers after the deadline. */
function withTime(run: MockRun, now: number): MockRun {
  if (run.since === null) return run;
  const spent = Math.max(0, Math.min(now, deadlineOf(run)) - run.since);
  return { ...changed(run, { spentMs: run.questions[run.at].spentMs + spent }), since: now };
}

export const shownMock = (run: MockRun, isVisible: boolean, now: number): MockRun =>
  isVisible ? { ...run, since: run.since ?? now } : { ...withTime(run, now), since: null };

export const movedTo = (run: MockRun, at: number, now: number): MockRun =>
  at === run.at || !run.questions[at] ? run : { ...withTime(run, now), at };

export const typedIn = (run: MockRun, typed: string) => changed(run, { typed });

/** The same choice again takes the answer back. */
export const chosenIn = (run: MockRun, option: string) => typedIn(run, run.questions[run.at].typed === option ? '' : option);

export const flaggedIn = (run: MockRun) => changed(run, { isFlagged: !run.questions[run.at].isFlagged });

/** The report of the exam, or null without an answer. */
export function mockReport(run: MockRun, now: number): QuizReportInput | null {
  const done = withTime(run, now);
  const answers: QuizAnswer[] = [];
  const blanks: QuizAnswer[] = [];
  done.questions.forEach((question, index) => {
    const { card, points, isFlagged, spentMs, isSheet } = question;
    const named = (option: string) => (isSheet ? option : withLetter(option, card.options));
    const typed = question.typed.trim();
    const place = card.options ? chosenOption(typed, card.options, run.rule) : null;
    (typed ? answers : blanks).push({
      deckId: card.deckId,
      question: card.question,
      answer: named(card.answers[0]),
      note: card.note,
      typed: place === null ? typed : named(card.options![place]),
      right: typed !== '' && isCardRight(typed, card, run.rule),
      tries: typed ? 1 : 0,
      seconds: Math.min(MAX_SECONDS, Math.round(spentMs / 100) / 10),
      ...(card.generated && { generated: true }),
      ...(card.variant && { variant: card.variant }),
      place: question.number ?? index + 1,
      points,
      flagged: isFlagged,
    });
  });
  if (!answers.length) return null;
  const endedAt = Math.max(run.startedAt, Math.min(now, deadlineOf(run)));
  return {
    channel: run.channel,
    title: run.title ?? 'Mock exam',
    kind: 'mock',
    ...(run.paper && { paper: run.paper }),
    ...(run.hasChoices && { hasChoices: true }),
    minutes: run.minutes,
    startedAt: new Date(run.startedAt).toISOString(),
    endedAt: new Date(endedAt).toISOString(),
    answers,
    blanks,
    total: done.questions.length,
  };
}

/** All questions of an exam in their order. */
export const mockQuestions = ({ answers, blanks = [] }: QuizReportInput) =>
  [...answers, ...blanks].sort((a, b) => (a.place ?? 0) - (b.place ?? 0));

const pointsOf = (answers: QuizAnswer[]) => answers.reduce((sum, { points = 0 }) => sum + points, 0);

export function mockScore(report: QuizReportInput) {
  const questions = counted(mockQuestions(report));
  const right = questions.filter((question) => question.right);
  return {
    points: pointsOf(right),
    maxPoints: pointsOf(questions),
    right: right.length,
    total: questions.length,
    seconds: Math.round((Date.parse(report.endedAt) - Date.parse(report.startedAt)) / 1000),
  };
}

export interface TopicScore {
  title: string;
  right: number;
  total: number;
  lost: number;
}

/** The score by topic, the one with the most lost points first. */
export function mockTopics(report: QuizReportInput, topicOf: (question: QuizAnswer) => string): TopicScore[] {
  const topics = new Map<string, TopicScore>();
  for (const question of counted(mockQuestions(report))) {
    const { right, points = 0 } = question;
    const title = topicOf(question);
    const topic = topics.get(title) ?? { title, right: 0, total: 0, lost: 0 };
    topics.set(title, { ...topic, right: topic.right + (right ? 1 : 0), total: topic.total + 1, lost: topic.lost + (right ? 0 : points) });
  }
  return [...topics.values()].sort((a, b) => b.lost - a.lost);
}

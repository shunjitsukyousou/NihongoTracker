import type { Check } from '../quiz/checks';
import { checkRewards } from '../utils/checkRewards';
import type { DayRange } from '../utils/period';
import api from './axiosConfig';

/** Keep the fields equal to Server/src/quizzes.rs. */
export interface QuizCard {
  question: string;
  /** Each of them is right. The first one is shown. */
  answers: string[];
  note: string;
  /** The choices in their order. The answers are among them. Without choices, the owner types the answer. */
  options?: string[];
  /** The text that some questions share. In a deck, it is the name of a text in `passages`. */
  passage?: string;
  /** How an answer to a generated problem is compared. The cards of a deck have none. */
  check?: Check;
  /** The time for the question, when it is not the one of all cards. */
  seconds?: number;
  /** A question of a quiz of the app. Without a `variant`, it comes back with other numbers. */
  generated?: boolean;
  /** The server gives it to cards of a deck with the same question. A question of the app has its ID here. An answer sends it back. */
  variant?: string;
}

export interface QuizDeckFields {
  /** The code of a language, or the ID of a STEM subject. */
  channel: string;
  /** The word that starts the quiz in a command. */
  name: string;
  title: string;
  instructions: string;
  /** The quiz that holds this one. It is missing on quizzes from older versions. */
  parent?: string | null;
  /** The STEM skill that it trains. Without one, it has the skill of the quiz that holds it. */
  skill?: string | null;
}

/** A deck in a list, with the number of its cards. */
export interface QuizDeck extends QuizDeckFields {
  _id: string;
  cards: number;
  createdAt: string;
  updatedAt: string;
  /** `app` for a quiz that comes with the app. The server does not know it. */
  source?: 'app';
}

export type FullQuizDeck = Omit<QuizDeck, 'cards'> & {
  cards: QuizCard[];
  /** The addresses of the images by the names that the cards use. */
  images?: Record<string, string>;
  /** The texts that cards share, by the names that the cards use. */
  passages?: Record<string, string>;
  /** The audio files that the cards name and this computer does not have. */
  missingAudio: string[];
};

export type QuizDeckInput = QuizDeckFields & { cards: QuizCard[]; images: Record<string, string>; passages: Record<string, string> };

export interface QuizAnswer {
  deckId: string;
  question: string;
  answer: string;
  note: string;
  /** The last answer of the owner, or an empty text. */
  typed: string;
  right: boolean;
  tries: number;
  seconds: number;
  generated?: boolean;
  /** The one of its card. */
  variant?: string;
  /** The number of the question in a mock exam, from 1. */
  place?: number;
  /** The points of the question in a mock exam. */
  points?: number;
  flagged?: boolean;
  /** What is wrong with the question, which can be empty. Such an answer does not count. */
  problem?: string;
  /** The question is corrected, so it leaves the list. */
  isSolved?: boolean;
}

/** An answer to a question that the owner reported as wrong. */
export interface QuizProblem {
  /** The ID of the report. */
  report: string;
  place: number;
  endedAt: string;
  answer: QuizAnswer;
}

/** Without a kind, a report is of a practice. A test and a conquest name their quizzes. */
export interface QuizReportInput {
  channel: string;
  title: string;
  startedAt: string;
  endedAt: string;
  answers: QuizAnswer[];
  kind?: 'practice' | 'test' | 'conquest' | 'review' | 'mock';
  decks?: string[];
  /** The questions of a mock exam without an answer. */
  blanks?: QuizAnswer[];
  /** The time limit of a mock exam. */
  minutes?: number;
  /** The ID of the real paper of a mock exam. */
  paper?: string;
  /** Whether a mock exam of Math or Physics had the choices A to D. */
  hasChoices?: boolean;
  /** The questions of a test or a mock exam, also the ones after a stop, or all cards of the quizzes of a conquest. */
  total?: number;
  /** The ID that the reports of one round of a conquest share. */
  round?: string;
  /** The cards that this round had before the quiz. */
  conquered?: number;
}

export type QuizReport = QuizReportInput & { _id: string };

export interface QuizMistake extends QuizCard {
  deckId: string;
  /** Null for a quiz of the app, because the server does not know it. */
  deckTitle: string | null;
  /** A quiz of the app has none here. */
  instructions?: string;
  missed: number;
  lastMissedAt: string;
}

/** The time of the quizzes of one day in one channel, before the log. */
export interface QuizTime {
  channel: string;
  /** YYYY-MM-DD */
  day: string;
  /** The IDs of the reports, the oldest one first. */
  reports: string[];
  titles: string[];
  /** The topics of the quizzes, for a log of STEM. A language has none. */
  topics?: string[];
  seconds: number;
  /** The real moments, only for a day with one quiz. */
  startedAt?: string;
  endedAt?: string;
}

export interface QuizScore {
  /** The ID of the report. */
  report: string;
  endedAt: string;
  right: number;
  total: number;
  isPassed: boolean;
}

/** All scores of the test of one quiz or one mix. */
export interface QuizTest {
  /** The IDs of its quizzes, in the order of the IDs. */
  decks: string[];
  title: string;
  /** The time of the next try, or null when it can start now. */
  nextAt: string | null;
  /** The newest score first. */
  scores: QuizScore[];
}

type DeckCard = QuizCard & { deckId: string; instructions: string };

/** The open cards of a conquest. `round` is null before its first report. */
export interface QuizConquest {
  round: string | null;
  /** All cards of the own quizzes. The page adds the ones of the app. */
  total: number;
  cards: DeckCard[];
  /**
   * What is right at the first try in the quizzes of the app: the ID of a quiz that makes its problems, or
   * `<ID of the quiz>:<variant>` for a question.
   */
  generators: string[];
}

/** The newest round of a conquest. */
export interface ConquestState {
  decks: string[];
  title: string;
  /** The numbers have only the cards of the own quizzes, as in `QuizConquest`. */
  total: number;
  conquered: number;
  generators: string[];
  lastAt: string;
}

/** Where the owner is with a quiz of the app. `again` is a learned quiz after a miss. */
export type QuizStep = 'practice' | 'check' | 'learned' | 'again';

export interface QuizReview {
  deckId: string;
  channel: string;
  step: QuizStep;
  /** The right answers in a row that end the step. */
  questions: number;
  /** YYYY-MM-DD, also a day before today. Null in the first practice. */
  dueOn: string | null;
  /** The day when the first practice ended, or null. */
  knownOn: string | null;
}

/** A question of a real paper. Keep the fields equal to Server/src/quiz_papers.rs. */
export interface PaperQuestion {
  /** Without `options`, it is only a summary, because the choices are in the copy of the owner. */
  text: string;
  options: string[] | null;
  /** The place of the right choice, or null when nobody knows its letter. */
  answer: number | null;
  /** The name of a text in `passages`. */
  passage: string | null;
  points: number;
  solution: string;
  note: string;
  topic: string;
  type: string;
  /** The lesson of its type, or an empty text. */
  lesson: string;
  isOfficial: boolean;
  hasFigure: boolean;
}

export interface QuizPaper {
  _id: string;
  channel: string;
  title: string;
  /** YYYY-MM-DD */
  date: string;
  minutes: number;
  count: number;
  /** A kept paper is `hidden` until the last part of the plan, and then `ready` for its exam. */
  seal: 'hidden' | 'ready' | null;
  /** A sealed paper has no questions. */
  questions?: PaperQuestion[];
  passages?: Record<string, string>;
}

/** The plan until the exam, in three parts. The days are the last ones of each part (YYYY-MM-DD). */
export interface ExamPlan {
  newUntil: string;
  reviewUntil: string;
  examOn: string;
  /** The mock exams of each week in the second and in the last part. */
  reviewMocks: number;
  examMocks: number;
}

export interface ExamPlanAnswer {
  plan: ExamPlan | null;
  weekStart: string;
  /** All mock exams, the newest first. */
  mocks: { channel: string; day: string }[];
}

/** The seconds of the newest answers to a quiz of the app that were right at the first try, the newest first. */
export interface RightTimes {
  deckId: string;
  seconds: number[];
}

export interface QuizTotals {
  answers: number;
  right: number;
  seconds: number;
}

export interface QuizDay extends QuizTotals {
  /** YYYY-MM-DD */
  day: string;
  quizzes: number;
  firstTry: number;
}

/** A null ID joins the answers of deleted quizzes. A quiz of the app has no title here. */
export type DeckTotals = QuizTotals & { id: string | null; title: string | null };

export interface QuizStatsAnswer {
  /** The days with a quiz, the oldest first. */
  days: QuizDay[];
  /** The quiz with the most answers first. */
  decks: DeckTotals[];
}

export const quizKeys = {
  decks: ['quiz', 'decks'],
  skills: ['quiz', 'skills'],
  deck: (id: string) => ['quiz', 'deck', id],
  /** The reports and the mistakes, which change together. */
  results: ['quiz', 'results'],
  reports: (channel: string, limit: number) => ['quiz', 'results', 'reports', channel, limit],
  mistakes: (channel: string) => ['quiz', 'results', 'mistakes', channel],
  time: ['quiz', 'results', 'time'],
  conquests: (channel: string) => ['quiz', 'results', 'conquests', channel],
  stats: (channel: string, range: DayRange) => ['quiz', 'results', 'stats', channel, range],
  problems: (channel: string) => ['quiz', 'results', 'problems', channel],
  times: (channel: string) => ['quiz', 'results', 'times', channel],
  plan: ['quiz', 'results', 'plan'],
  mocks: (channel: string) => ['quiz', 'results', 'mocks', channel],
  /** An exam or a change of the plan can open a paper. */
  papers: (channel: string) => ['quiz', 'results', 'papers', channel],
  reviews: ['quiz', 'results', 'reviews'],
  tests: (channel: string) => ['quiz', 'results', 'tests', channel],
} as const;

export async function getQuizDecksFn() {
  return (await api.get<QuizDeck[]>('quiz/decks')).data;
}

/** The ID of the STEM skill of each quiz that has one, by the ID of the quiz. */
export async function getQuizSkillsFn() {
  return (await api.get<Record<string, string>>('quiz/skills')).data;
}

export async function getQuizDeckFn(id: string) {
  return (await api.get<FullQuizDeck>(`quiz/decks/${id}`)).data;
}

/** The cards of some quizzes and of all quizzes in them, each card once. */
export async function getQuizCardsFn(deckIds: string[]) {
  const params = new URLSearchParams(deckIds.map((id) => ['deck', id]));
  return (await api.get<DeckCard[]>('quiz/cards', { params })).data;
}

export async function addQuizDeckFn(deck: QuizDeckInput) {
  return (await api.post<QuizDeck>('quiz/decks', deck)).data;
}

export async function updateQuizDeckFn(id: string, deck: QuizDeckInput) {
  return (await api.patch<QuizDeck>(`quiz/decks/${id}`, deck)).data;
}

/** Adds an image that `shrinkPhoto` made, and gives its address. */
export async function addQuizImageFn(file: Blob) {
  const { data } = await api.post<{ url: string }>('quiz/images', file, { headers: { 'Content-Type': file.type } });
  return data.url;
}

/** Keeps an audio file of a deck on this computer. */
export async function addQuizAudioFn(deckId: string, name: string, file: Blob) {
  await api.put(`quiz/decks/${deckId}/files/${encodeURIComponent(name)}`, file, {
    headers: { 'Content-Type': 'application/octet-stream' },
  });
}

export async function deleteQuizDeckFn(id: string) {
  await api.delete(`quiz/decks/${id}`);
}

export async function getQuizReportsFn(channel: string, limit: number) {
  const params = { channel, limit };
  return (await api.get<{ total: number; reports: QuizReport[] }>('quiz/reports', { params })).data;
}

/** The same key again gives the same report. */
export async function addQuizReportFn(report: QuizReportInput, key: string) {
  const { data } = await api.post<QuizReport>('quiz/reports', report, { headers: { 'Idempotency-Key': key } });
  checkRewards();
  return data;
}

/** Counts missed answers of a saved report as right, by their places. */
export async function countAsRightFn(reportId: string, right: number[]) {
  const { data } = await api.patch<QuizReport>(`quiz/reports/${reportId}`, { right });
  checkRewards();
  return data;
}

/** The mock exams of a channel, the newest first. */
export async function getMockExamsFn(channel: string) {
  return (await api.get<{ reports: QuizReport[] }>('quiz/reports', { params: { channel, kind: 'mock', limit: 200 } })).data.reports;
}

/** The real papers of a channel, the newest first. */
export async function getQuizPapersFn(channel: string) {
  return (await api.get<QuizPaper[]>('quiz/papers', { params: { channel } })).data;
}

/** A paper with its questions, also a sealed one that is ready. */
export async function getQuizPaperFn(id: string) {
  return (await api.get<Omit<QuizPaper, 'count' | 'seal'> & { questions: PaperQuestion[] }>(`quiz/papers/${id}`)).data;
}

/** Saves the papers of a file, for all channels, and gives their number. */
export async function importQuizPapersFn(file: unknown) {
  return (await api.post<{ papers: number }>('quiz/papers', file)).data.papers;
}

export async function deleteQuizPaperFn(id: string) {
  await api.delete(`quiz/papers/${id}`);
}

/** Reports the question of an answer as wrong. Without a text, the answer counts again. */
export async function setQuizProblemFn(reportId: string, problem: { place: number; text: string | null; isSolved?: boolean }) {
  return (await api.patch<QuizReport>(`quiz/reports/${reportId}`, { problem })).data;
}

/** The questions of a channel that are wrong and not solved yet, the newest first. */
export async function getQuizProblemsFn(channel: string) {
  return (await api.get<QuizProblem[]>('quiz/problems', { params: { channel } })).data;
}

export async function deleteQuizReportFn(id: string) {
  await api.delete(`quiz/reports/${id}`);
}

export async function getQuizTestsFn(channel: string) {
  return (await api.get<QuizTest[]>('quiz/tests', { params: { channel } })).data;
}

/** The cards that are open in the conquest of some quizzes. A restart opens all of them. */
export async function getConquestFn(channel: string, deckIds: string[], isRestart = false) {
  const params = new URLSearchParams([['channel', channel], ...deckIds.map((id) => ['deck', id])]);
  if (isRestart) params.set('restart', 'true');
  return (await api.get<QuizConquest>('quiz/conquest', { params })).data;
}

export async function getConquestsFn(channel: string) {
  return (await api.get<ConquestState[]>('quiz/conquests', { params: { channel } })).data;
}

/** The quizzes of the app of all channels. The ones to review first are at the start. */
export async function getQuizReviewsFn() {
  return (await api.get<{ quizzes: QuizReview[] }>('quiz/reviews')).data.quizzes;
}

export async function getRightTimesFn(channel: string) {
  return (await api.get<RightTimes[]>('quiz/times', { params: { channel } })).data;
}

export async function getExamPlanFn() {
  return (await api.get<ExamPlanAnswer>('quiz/plan')).data;
}

/** Null removes the plan. */
export async function setExamPlanFn(plan: ExamPlan | null) {
  return (await api.put<ExamPlanAnswer>('quiz/plan', { plan })).data;
}

export async function getQuizStatsFn(channel: string, range: DayRange) {
  return (await api.get<QuizStatsAnswer>('quiz/stats', { params: { channel, ...range } })).data;
}

/** The time of the quizzes without a log, by day and channel. */
export async function getQuizTimeFn() {
  return (await api.get<QuizTime[]>('quiz/time')).data;
}

/** Takes the time of these reports off the list. */
export async function markQuizTimeFn(reports: string[]) {
  await api.post('quiz/time', { reports });
}

export async function getQuizMistakesFn(channel: string) {
  return (await api.get<QuizMistake[]>('quiz/mistakes', { params: { channel } })).data;
}

/** The deck, the note type, and the fields of Anki for the cards of a channel. */
export interface AnkiTarget {
  deck: string;
  noteType: string;
  question: string;
  answers: string;
  /** Without a field, the note of a card goes below its answers. */
  note: string | null;
}

export interface AnkiPlaces {
  decks: string[];
  noteTypes: { name: string; fields: string[] }[];
}

export interface AddedToAnki {
  added: number;
  /** The cards that Anki had already. */
  known: number;
  failed: number;
  /** The files of the cards that this computer does not have. */
  missingFiles: number;
  /** What Anki says about the first card that failed. */
  error: string | null;
}

/** The notes of one type in a deck of Anki. */
export interface AnkiTable {
  noteType: string;
  fields: string[];
  rows: string[][];
}

export const ankiKeys = {
  places: ['quizAnki', 'places'],
  target: (channel: string) => ['quizAnki', 'target', channel],
} as const;

export async function getAnkiPlacesFn() {
  return (await api.get<AnkiPlaces>('quiz/anki')).data;
}

/** Null until the owner chooses. */
export async function getAnkiTargetFn(channel: string) {
  return (await api.get<AnkiTarget | null>(`quiz/channels/${channel}/anki`)).data;
}

export async function setAnkiTargetFn(channel: string, target: AnkiTarget) {
  return (await api.put<AnkiTarget>(`quiz/channels/${channel}/anki`, target)).data;
}

export async function addToAnkiFn(channel: string, cards: (QuizCard & { deckId: string })[]) {
  return (await api.post<AddedToAnki>(`quiz/channels/${channel}/anki/cards`, { cards })).data;
}

/** The notes of a deck, by note type. The largest table is the first one. */
export async function getAnkiTablesFn(deck: string) {
  return (await api.get<AnkiTable[]>('quiz/anki/notes', { params: { deck } })).data;
}

/** A file of the media folder of Anki. */
export async function getAnkiFileFn(name: string) {
  const path = `quiz/anki/files/${encodeURIComponent(name)}`;
  const { data } = await api.get<Blob>(path, { responseType: 'blob' });
  return new File([data], name);
}

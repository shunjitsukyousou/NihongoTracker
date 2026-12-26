import api from './axiosConfig';

/** Keep the fields equal to Server/src/quizzes.rs. */
export interface QuizCard {
  question: string;
  /** Each of them is right. The first one is shown. */
  answers: string[];
  note: string;
}

export interface QuizDeckFields {
  /** The code of a language, or the ID of a STEM subject. */
  channel: string;
  /** The word that starts the quiz in a command. */
  name: string;
  title: string;
  instructions: string;
}

/** A deck in a list, with the number of its cards. */
export interface QuizDeck extends QuizDeckFields {
  _id: string;
  cards: number;
  createdAt: string;
  updatedAt: string;
}

export type FullQuizDeck = Omit<QuizDeck, 'cards'> & { cards: QuizCard[] };

export type QuizDeckInput = QuizDeckFields & { cards: QuizCard[] };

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
}

export interface QuizReportInput {
  channel: string;
  title: string;
  startedAt: string;
  endedAt: string;
  answers: QuizAnswer[];
}

export type QuizReport = QuizReportInput & { _id: string };

export interface QuizMistake extends QuizCard {
  deckId: string;
  deckTitle: string;
  missed: number;
  lastMissedAt: string;
}

export const quizKeys = {
  decks: ['quiz', 'decks'],
  deck: (id: string) => ['quiz', 'deck', id],
  /** The reports and the mistakes, which change together. */
  results: ['quiz', 'results'],
  reports: (channel: string, limit: number) => ['quiz', 'results', 'reports', channel, limit],
  mistakes: (channel: string) => ['quiz', 'results', 'mistakes', channel],
} as const;

export async function getQuizDecksFn() {
  return (await api.get<QuizDeck[]>('quiz/decks')).data;
}

export async function getQuizDeckFn(id: string) {
  return (await api.get<FullQuizDeck>(`quiz/decks/${id}`)).data;
}

export async function addQuizDeckFn(deck: QuizDeckInput) {
  return (await api.post<QuizDeck>('quiz/decks', deck)).data;
}

export async function updateQuizDeckFn(id: string, deck: QuizDeckInput) {
  return (await api.patch<QuizDeck>(`quiz/decks/${id}`, deck)).data;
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
  return (await api.post<QuizReport>('quiz/reports', report, { headers: { 'Idempotency-Key': key } })).data;
}

export async function deleteQuizReportFn(id: string) {
  await api.delete(`quiz/reports/${id}`);
}

export async function getQuizMistakesFn(channel: string) {
  return (await api.get<QuizMistake[]>('quiz/mistakes', { params: { channel } })).data;
}

import type { Check } from '../quiz/checks';
import api from './axiosConfig';

/** Keep the fields equal to Server/src/quizzes.rs. */
export interface QuizCard {
  question: string;
  /** Each of them is right. The first one is shown. */
  answers: string[];
  note: string;
  /** The choices in their order. The answers are among them. Without choices, the owner types the answer. */
  options?: string[];
  /** How an answer to a generated problem is compared. The cards of a deck have none. */
  check?: Check;
  /** The time for the question, when it is not the one of all cards. */
  seconds?: number;
  /** A problem that a quiz of the app made. It comes back with other numbers. */
  generated?: boolean;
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
}

/** A deck in a list, with the number of its cards. */
export interface QuizDeck extends QuizDeckFields {
  _id: string;
  cards: number;
  createdAt: string;
  updatedAt: string;
  /** `app` for a quiz that comes with the app and makes its problems. The server does not know it. */
  source?: 'app';
}

export type FullQuizDeck = Omit<QuizDeck, 'cards'> & {
  cards: QuizCard[];
  /** The addresses of the images by the names that the cards use. */
  images?: Record<string, string>;
  /** The audio files that the cards name and this computer does not have. */
  missingAudio: string[];
};

export type QuizDeckInput = QuizDeckFields & { cards: QuizCard[]; images: Record<string, string> };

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
  /** Null for a quiz of the app, because the server does not know it. */
  deckTitle: string | null;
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

/** The cards of some quizzes and of all quizzes in them, each card once. */
export async function getQuizCardsFn(deckIds: string[]) {
  const params = new URLSearchParams(deckIds.map((id) => ['deck', id]));
  return (await api.get<(QuizCard & { deckId: string; instructions: string })[]>('quiz/cards', { params })).data;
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
  return (await api.post<QuizReport>('quiz/reports', report, { headers: { 'Idempotency-Key': key } })).data;
}

/** Counts missed answers of a saved report as right, by their places. */
export async function countAsRightFn(reportId: string, right: number[]) {
  return (await api.patch<QuizReport>(`quiz/reports/${reportId}`, { right })).data;
}

export async function deleteQuizReportFn(id: string) {
  await api.delete(`quiz/reports/${id}`);
}

export async function getQuizMistakesFn(channel: string) {
  return (await api.get<QuizMistake[]>('quiz/mistakes', { params: { channel } })).data;
}

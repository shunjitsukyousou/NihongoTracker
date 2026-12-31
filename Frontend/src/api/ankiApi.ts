import api from './axiosConfig';

/** The reviews of today that no log covers yet. */
export interface IAnkiPending {
  reviews: number;
  /** Milliseconds. */
  time: number;
  /** The ID of the newest review. A log of the time covers all reviews up to it. */
  until: number;
}

export interface IAnkiDeck {
  _id: string;
  name: string;
  language: string;
  /** In the overview, never before the start of the day. */
  loggedUntil: number;
  /** The field that has the word on the cards. Without it, the deck gives no known words. */
  wordField?: string | null;
  createdAt: string;
  /** Null while Anki does not answer. */
  found: boolean | null;
  pending: IAnkiPending | null;
}

/** The logs that the app makes before the day ends. */
export interface IAnkiAutoLog {
  isOn: boolean;
  /** The moment of the run of today. */
  at: string;
  /** Why the last run did not open Anki or did not sync it. */
  problem: { part: 'open' | 'sync'; text: string } | null;
}

export interface IAnkiOverview {
  connected: boolean;
  error: string | null;
  ankiDecks: string[];
  decks: IAnkiDeck[];
  autoLog: IAnkiAutoLog;
}

export async function setAnkiAutoLogFn(isOn: boolean): Promise<void> {
  await api.put('anki/auto-log', { isOn });
}

interface IAttachAnkiDeck {
  name: string;
  language: string;
  /** Reviews after this time in milliseconds count. Now when missing. */
  since?: number;
}

export async function getAnkiOverviewFn(): Promise<IAnkiOverview> {
  const { data } = await api.get<IAnkiOverview>('anki');
  return data;
}

export async function attachAnkiDeckFn(deck: IAttachAnkiDeck): Promise<IAnkiDeck> {
  const { data } = await api.post<IAnkiDeck>('anki/decks', deck);
  return data;
}

export async function updateAnkiDeckFn(
  id: string,
  changes: { language?: string; loggedUntil?: number },
): Promise<IAnkiDeck> {
  const { data } = await api.patch<IAnkiDeck>(`anki/decks/${id}`, changes);
  return data;
}

export async function detachAnkiDeckFn(id: string): Promise<void> {
  await api.delete(`anki/decks/${id}`);
}

export interface IAnkiFields {
  fields: { name: string; example: string }[];
  /** The field that probably has the word. */
  suggested: string | null;
}

export interface IKnownWords {
  /** True when a Japanese deck has a word field. */
  isOn: boolean;
  words: number;
  readAt: string | null;
  /** The titles with an estimate. */
  titles: number;
  /** The titles whose words the app did not read yet. */
  waiting: number;
}

export async function getAnkiFieldsFn(id: string): Promise<IAnkiFields> {
  const { data } = await api.get<IAnkiFields>(`anki/decks/${id}/fields`);
  return data;
}

export async function getKnownWordsFn(): Promise<IKnownWords> {
  const { data } = await api.get<IKnownWords>('anki/words');
  return data;
}

/** Saves the field and reads the words again, which can take some seconds. */
export async function chooseWordFieldFn(id: string, field: string | null): Promise<IKnownWords> {
  const { data } = await api.put<IKnownWords>(`anki/decks/${id}/words`, { field });
  return data;
}

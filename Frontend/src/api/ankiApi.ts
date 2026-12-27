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
  createdAt: string;
  /** Null while Anki does not answer. */
  found: boolean | null;
  pending: IAnkiPending | null;
}

export interface IAnkiOverview {
  connected: boolean;
  error: string | null;
  ankiDecks: string[];
  decks: IAnkiDeck[];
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

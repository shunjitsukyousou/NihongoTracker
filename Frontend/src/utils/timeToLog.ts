import type { IAnkiDeck, IAnkiPending } from '../api/ankiApi';
import { CUSTOM_PROGRAM, type IPlaySession } from '../api/programsApi';
import type { ICreateLog } from '../types';
import type { LogValues } from './logStart';
import { measuredMinutes } from './playTime';
import { readLastLoggedVolume } from './volumes';

/** Measured time that has no log yet, with the log that saves it as it is. */
export interface TimeToLog {
  /** The key of the save. It names the measured time, so a second press makes no second log. */
  key: string;
  /** The ID of the play session or the deck. */
  id: string;
  /** The newest review that the log covers. Only Anki has one. */
  until?: number;
  name: string;
  log: ICreateLog;
}

/** An Anki deck with review time to log. */
export type WaitingDeck = IAnkiDeck & { pending: IAnkiPending };

export const hasReviewTime = (deck: IAnkiDeck): deck is WaitingDeck => (deck.pending?.time ?? 0) > 0;

/** The key of a log of a play session. Another save for the same session makes no second log. */
export const playSessionKey = (session: IPlaySession) => `play-session:${session._id}`;

/** The amounts of a play session for the log form. */
export function sessionValues(session: IPlaySession): LogValues {
  const total = measuredMinutes(session.seconds);
  const time = {
    hours: Math.floor(total / 60),
    minutes: total % 60,
    startedAt: session.startedAt,
    endedAt: session.lastSeenAt,
    ...(session.characters ? { chars: session.characters, pace: session.parts } : {}),
    ...(session.characters && session.lookups != null ? { lookups: session.lookups } : {}),
  };
  // A custom program has no title, so its log uses the name as the description.
  return session.type === CUSTOM_PROGRAM
    ? { ...time, type: session.logType ?? 'other', description: session.media.title.contentTitleNative }
    : time;
}

/** The log that the form saves without a change. Null when the form needs an answer first, such as the episodes of an anime. */
export function sessionToLog(session: IPlaySession): TimeToLog | null {
  const { type: customType, hours = 0, minutes = 0, chars = 0, startedAt, endedAt, pace, lookups } = sessionValues(session);
  const name = session.media.title.contentTitleNative;
  const type = session.type === CUSTOM_PROGRAM ? customType! : session.type;
  if (type === 'anime' || !name.trim()) return null;
  const title =
    session.type === CUSTOM_PROGRAM
      ? { description: name, mediaTitle: name }
      : {
          description: '',
          mediaId: session.mediaId,
          volume: type === 'manga' || type === 'light-novel' ? readLastLoggedVolume(type, session.mediaId) : undefined,
        };
  return {
    key: playSessionKey(session),
    id: session._id,
    name,
    // The server chooses the language, as it does for the form.
    log: {
      type,
      ...title,
      episodes: 0,
      pages: 0,
      chars,
      time: hours * 60 + minutes,
      date: new Date(),
      startedAt,
      endedAt,
      pace,
      lookups,
      isAdult: false,
    },
  };
}

/** The key starts from the last logged review, so it stays the same until the deck moves on. */
export const ankiLogKey = (deck: IAnkiDeck) => `anki:${deck._id}:${deck.loggedUntil}`;

export const deckToLog = (deck: WaitingDeck): TimeToLog => ({
  key: ankiLogKey(deck),
  id: deck._id,
  until: deck.pending.until,
  name: deck.name,
  log: {
    type: 'anki',
    description: deck.name,
    mediaTitle: deck.name,
    time: measuredMinutes(deck.pending.time / 1000),
    date: new Date(),
    language: deck.language,
    isAdult: false,
  },
});

/**
 * The shown decks with the newest review time. Another window or a phone can have logged one. When
 * Anki does not answer anymore, the shown time counts if no log came after it.
 */
export function newestDecks(shown: WaitingDeck[], now: IAnkiDeck[]): WaitingDeck[] {
  return shown.flatMap((deck) => {
    const newest = now.find(({ _id }) => _id === deck._id);
    if (!newest) return [];
    const pending = newest.pending ?? (newest.loggedUntil === deck.loggedUntil ? deck.pending : null);
    return [{ ...newest, pending }].filter(hasReviewTime);
  });
}

import type { IAnkiDeck, IAnkiPending } from '../api/ankiApi';
import { CUSTOM_PROGRAM, type IPlaySession, type LoggedPart } from '../api/programsApi';
import type { QuizTime } from '../api/quizApi';
import { QUIZZES_ID, type LogChange } from '../stem/types';
import type { ICreateLog } from '../types';
import { parseDateValue } from './dateInput';
import type { LogValues } from './logStart';
import { momentOfLog, type LogMoment } from './logTimes';
import { measuredMinutes } from './playTime';
import { isLanguageChannel } from './quizChannel';
import { readLastLoggedVolume } from './volumes';

/** Measured time that has no log yet, with the log that saves it as it is. */
export interface TimeToLog {
  /** The key of the save. It names the measured time, so a second press makes no second log. */
  key: string;
  /** The ID of the play session or the deck. */
  id: string;
  /** The part of the play session that the log covers. */
  part?: LoggedPart;
  /** The newest review that the log covers. Only Anki has one. */
  until?: number;
  /** The reports of quizzes that the log covers. */
  reports?: string[];
  name: string;
  log: ICreateLog;
}

/** The time of STEM quizzes, which goes to a STEM log. */
export interface StemTimeToLog extends Pick<TimeToLog, 'key' | 'name'> {
  reports: string[];
  stemLog: LogChange & { minutes: number };
}

/** An Anki deck with review time to log. */
export type WaitingDeck = IAnkiDeck & { pending: IAnkiPending };

export const hasReviewTime = (deck: IAnkiDeck): deck is WaitingDeck => (deck.pending?.time ?? 0) > 0;

/** The key of a log of a play session. Another save for the same session makes no second log. */
export const playSessionKey = (session: IPlaySession) => `play-session:${session._id}`;

/** What a log of this session covers. The program can still run until the save. */
export const loggedPart = ({ _id, seconds, characters, lookups, lastSeenAt }: IPlaySession): LoggedPart => ({
  sessionId: _id,
  seconds,
  characters,
  lookups: lookups ?? undefined,
  until: lastSeenAt,
});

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
    part: loggedPart(session),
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

/** The first quiz names the time, so the key stays the same when another quiz comes before a second save. */
export const quizLogKey = ({ reports }: QuizTime) => `quiz:${reports[0]}`;

const MAX_NAMES = 100;

/** The titles of the quizzes, as the name of their log. */
export function quizNames({ titles }: QuizTime) {
  const names = titles.join(', ');
  return names.length > MAX_NAMES ? `${names.slice(0, MAX_NAMES - 3)}...` : names;
}

/** The topics of the quizzes. When the server finds none, the log has the subject. */
export const quizTopics = ({ topics, channel }: QuizTime) => (topics?.length ? topics : [channel]);

/** The moment of a log for a day of quizzes. */
const quizMoment = (time: QuizTime, today: string, zone: Zone): LogMoment =>
  momentOfLog(time.day === today ? undefined : parseDateValue(time.day), zone, time);

type Zone = Parameters<typeof momentOfLog>[1];

export function quizToLog(time: QuizTime, today: string, zone: Zone): TimeToLog | StemTimeToLog {
  const item = { key: quizLogKey(time), reports: time.reports, name: quizNames(time) };
  const moment = quizMoment(time, today, zone);
  const minutes = measuredMinutes(time.seconds);
  if (!isLanguageChannel(time.channel)) {
    const { date = new Date(), dayOnly = false, ...times } = moment;
    const study = { resourceId: QUIZZES_ID, topics: quizTopics(time), minutes, note: quizNote(time) };
    return { ...item, stemLog: { ...times, date: date.toISOString(), dayOnly, ...study } };
  }
  const log: ICreateLog = {
    type: 'quiz', description: item.name, mediaTitle: item.name, time: minutes, language: time.channel, isAdult: false,
    ...moment, date: moment.date ?? new Date(),
  };
  return { ...item, id: time.reports[0], log };
}

/** A STEM log has no name, so its note says what it was. */
export const quizNote = (time: QuizTime) => `Quiz: ${quizNames(time)}`;

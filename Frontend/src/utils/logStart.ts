import type { ILog, IMediaDocument } from '../types';
import type { IAnkiDeck } from '../api/ankiApi';
import type { QuizTime } from '../api/quizApi';
import { CUSTOM_PROGRAM, type IPlaySession, type LoggedPart } from '../api/programsApi';
import { QUIZZES_ID } from '../stem/types';
import type { LogTimes } from './logTimes';
import { measuredMinutes } from './playTime';
import { isLanguageChannel } from './quizChannel';
import { ankiLogKey, loggedPart, playSessionKey, quizLogKey, quizNames, quizTopics, sessionValues } from './timeToLog';

/** The measured values that the log form starts with. */
export interface LogValues extends LogTimes {
  type?: ILog['type'];
  /** The name of a log without a title. */
  description?: string;
  chars?: number;
  /** The characters of each 5 minutes. The form does not show them. */
  pace?: number[];
  lookups?: number;
  hours?: number;
  minutes?: number;
  /** Preselects the language, such as the one of an Anki deck. */
  language?: string;
  /** A long time that the user already confirmed. */
  keptMinutes?: number;
  /** The day of the study (YYYY-MM-DD), when it was not today. */
  day?: string;
  /** The STEM topics of the time. */
  topics?: string[];
  /** The STEM resource of the time. */
  resourceId?: string;
}

const TITLE_FIELDS = [
  'contentId', 'type', 'title', 'originalLanguage', 'contentImage', 'coverImage', 'isAdult', 'isAdultImage',
  'episodes', 'episodeDuration', 'runtime', 'chapters', 'volumes',
] as const;

type StartTitle = Pick<IMediaDocument, (typeof TITLE_FIELDS)[number]>;

/** The place that measured the time. A save of the log takes the time off its list. */
export type MeasuredBy =
  | ({ kind: 'program' } & LoggedPart)
  /** `until` is the newest review that the log covers. Null when the log covers no new reviews. */
  | { kind: 'anki'; deckId: string; until: number | null }
  | { kind: 'quiz'; reports: string[] }
  | { kind: 'timer'; startedAt: number };

/** What the log page shows when a button elsewhere opens it. The browser keeps it with the history entry. */
export interface LogStart {
  title?: StartTitle;
  values?: LogValues;
  measuredBy?: MeasuredBy;
  /** Names the measured time, so a repeated save makes no second log. */
  saveKey?: string;
  /** Puts the focus in the first amount, for a form that opens from the keyboard. */
  focusAmount?: boolean;
}

/** Keeps only the fields that the form reads, because the browser limits the size of a history entry. */
export const titleStart = (media: StartTitle): LogStart & { title: StartTitle } => ({
  title: Object.fromEntries(TITLE_FIELDS.map((field) => [field, media[field]])) as StartTitle,
});

export const playSessionStart = (session: IPlaySession): LogStart => ({
  ...(session.type === CUSTOM_PROGRAM ? {} : titleStart(session.media as StartTitle)),
  values: sessionValues(session),
  measuredBy: { kind: 'program', ...loggedPart(session) },
  saveKey: playSessionKey(session),
});

/** The review time of a deck at the moment of the press, so the reviews that the log covers stay fixed. */
export function ankiStart(deck: IAnkiDeck): LogStart {
  const until = deck.pending && deck.pending.until > deck.loggedUntil ? deck.pending.until : null;
  const total = deck.pending?.time ? measuredMinutes(deck.pending.time / 1000) : 0;
  return {
    values: {
      type: 'anki',
      description: deck.name,
      language: deck.language,
      hours: Math.floor(total / 60),
      minutes: total % 60,
    },
    measuredBy: { kind: 'anki', deckId: deck._id, until },
    // Without new reviews, the deck does not change, so a second log needs a key of its own.
    saveKey: until ? ankiLogKey(deck) : undefined,
  };
}

/** The time of the quizzes of one day. A STEM channel opens the STEM form. */
export function quizStart(time: QuizTime, today: string): LogStart {
  const total = measuredMinutes(time.seconds);
  const isStem = !isLanguageChannel(time.channel);
  return {
    values: {
      type: 'quiz',
      description: quizNames(time),
      hours: Math.floor(total / 60),
      minutes: total % 60,
      startedAt: time.startedAt,
      endedAt: time.endedAt,
      ...(isStem ? { topics: quizTopics(time), resourceId: QUIZZES_ID } : { language: time.channel }),
      ...(time.day === today ? {} : { day: time.day }),
    },
    measuredBy: { kind: 'quiz', reports: time.reports },
    saveKey: quizLogKey(time),
  };
}

/** The log of the immersion timer. `startedAt` of the session names it. */
export const timerStart = (media: StartTitle, startedAt: number, values: LogValues): LogStart => ({
  ...titleStart(media),
  values,
  measuredBy: { kind: 'timer', startedAt },
  saveKey: `timer:${startedAt}`,
});

/** True when the start has a time, which wins over the time of the episodes. */
export const hasMeasuredTime = ({ values }: LogStart) => Boolean(values?.hours || values?.minutes);

const STATE_KEY = 'logStart';

export const logStartState = (start: LogStart) => ({ [STATE_KEY]: start });

/** Reads the start from the state of a history entry. */
export const readLogStart = (state: unknown): LogStart | undefined =>
  (state as Record<string, LogStart | undefined> | null)?.[STATE_KEY];

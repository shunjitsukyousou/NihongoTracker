import type { MediaStatusAnswer } from '../api/trackerApi';
import type { ILog, IMediaDocument, IMediaTrack } from '../types';
import { languageName, logLanguage } from './immersionLanguages';

type Repeated = Pick<IMediaDocument, 'type' | 'mediaStatus' | 'pass'>;
type Tracked = Pick<IMediaDocument, 'pass' | 'trackLanguage' | 'tracks'>;

const WATCH = { again: 'Rewatching', done: 'Rewatched', each: 'Each watch', name: 'rewatch', names: 'rewatches', first: 'First watch' };
const READ = { again: 'Rereading', done: 'Reread', each: 'Each read', name: 'reread', names: 'rereads', first: 'First read' };
const PLAY = { again: 'Replaying', done: 'Replayed', each: 'Each play', name: 'replay', names: 'replays', first: 'First play' };

/** The words for a repeat of a title: rewatch, reread, or replay. */
export function repeatWords(type: IMediaDocument['type']) {
  if (type === 'game') return PLAY;
  return type === 'anime' || type === 'movie' || type === 'tv show' || type === 'video' ? WATCH : READ;
}

/** Such as "Rewatched 2 times". */
export function repeatCountText(type: IMediaDocument['type'], count: number) {
  return `${repeatWords(type).done} ${count} ${count === 1 ? 'time' : 'times'}`;
}

/** The name of a pass, such as "First read" and "Reread 1", or "First read (Chinese)" beside another language. */
export function passName(type: IMediaDocument['type'], pass: number, language?: string) {
  const { first, name } = repeatWords(type);
  const text = pass > 1 ? `${name[0].toUpperCase()}${name.slice(1)} ${pass - 1}` : first;
  return language ? `${text} (${languageName(language)})` : text;
}

/** The status "Rewatching" of an open repeat, or null for the usual label. */
export function repeatingLabel(media: Repeated | null | undefined) {
  return media && (media.pass ?? 1) > 1 && media.mediaStatus === 'in_progress' ? repeatWords(media.type).again : null;
}

/** The label of a status in a list, with its language when the title has more than one. */
export function statusText(media: Repeated & Tracked, label: string) {
  const text = repeatingLabel(media) ?? label;
  return media.tracks && media.trackLanguage ? `${text} (${languageName(media.trackLanguage)})` : text;
}

/** The title with the status, the pass, and the dates of one language. Null keeps the ones that it has. */
export function withTrack<T extends Partial<IMediaDocument>>(media: T, language: string | null | undefined): T {
  if (!language || language === media.trackLanguage) return media;
  const track = media.tracks?.find((one) => one.language === language);
  if (!track) return media;
  const { language: trackLanguage, ...fields }: IMediaTrack = track;
  return { ...media, ...fields, trackLanguage };
}

/** The title after a change of its status. The answer has the language that changed. */
export function withStatusAnswer(media: IMediaDocument, answer: MediaStatusAnswer): IMediaDocument {
  const { isCompleted, completedAt, autoCompleteSuppressed, status, pass, repeatCount, trackedRepeats, finishDates, trackLanguage, tracks } = answer;
  return {
    ...media, isCompleted, completedAt, autoCompleteSuppressed, mediaStatus: status, pass, repeatCount, trackedRepeats, finishDates,
    trackLanguage, tracks,
  };
}

/** The logs that count toward the progress of the current watch or read, in the language of the status. */
export function currentPassLogs<T extends Pick<ILog, 'pass' | 'language'>>(logs: T[], media: Tracked | null | undefined): T[] {
  const { pass = 1, trackLanguage } = media ?? {};
  return logs.filter((log) => (log.pass ?? 1) >= pass && (!trackLanguage || logLanguage(log) === trackLanguage));
}

/** The logs of a new log form: the current watch or read in its language, which can be a new one for the title. */
export function passLogsIn<T extends Pick<ILog, 'pass' | 'language'>>(logs: T[], media: Tracked | null | undefined, language: string): T[] {
  const inLanguage = logs.filter((log) => logLanguage(log) === language);
  return currentPassLogs(inLanguage, media && withTrack(media, language));
}

export interface PassLogs<T> {
  pass: number;
  /** Only when the logs have more than one language. */
  language?: string;
  logs: T[];
}

/** The logs of each pass, the first pass first. Each language has passes of its own. */
export function logsByPass<T extends Pick<ILog, 'pass' | 'language'>>(logs: T[]): PassLogs<T>[] {
  const languages = [...new Set(logs.map(logLanguage))].sort();
  return languages.flatMap((language) => {
    const own = logs.filter((log) => logLanguage(log) === language);
    const passes = [...new Set(own.map(({ pass }) => pass ?? 1))].sort((a, b) => a - b);
    return passes.map((pass) => ({
      pass,
      ...(languages.length > 1 && { language }),
      logs: own.filter((log) => (log.pass ?? 1) === pass),
    }));
  });
}

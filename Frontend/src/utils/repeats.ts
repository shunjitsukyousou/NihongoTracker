import type { ILog, IMediaDocument } from '../types';

type Repeated = Pick<IMediaDocument, 'type' | 'mediaStatus' | 'pass'>;

const WATCH = { again: 'Rewatching', done: 'Rewatched', name: 'rewatch', names: 'rewatches', first: 'First watch' };
const READ = { again: 'Rereading', done: 'Reread', name: 'reread', names: 'rereads', first: 'First read' };
const PLAY = { again: 'Replaying', done: 'Replayed', name: 'replay', names: 'replays', first: 'First play' };

/** The words for a repeat of a title: rewatch, reread, or replay. */
export function repeatWords(type: IMediaDocument['type']) {
  if (type === 'game') return PLAY;
  return type === 'anime' || type === 'movie' || type === 'tv show' || type === 'video' ? WATCH : READ;
}

/** Such as "Rewatched 2 times". */
export function repeatCountText(type: IMediaDocument['type'], count: number) {
  return `${repeatWords(type).done} ${count} ${count === 1 ? 'time' : 'times'}`;
}

/** The name of a pass, such as "First read" and "Reread 1". */
export function passName(type: IMediaDocument['type'], pass: number) {
  const { first, name } = repeatWords(type);
  return pass > 1 ? `${name[0].toUpperCase()}${name.slice(1)} ${pass - 1}` : first;
}

/** The status "Rewatching" of an open repeat, or null for the usual label. */
export function repeatingLabel(media: Repeated | null | undefined) {
  return media && (media.pass ?? 1) > 1 && media.mediaStatus === 'in_progress' ? repeatWords(media.type).again : null;
}

/** The logs that count toward the progress of the current watch or read. */
export function currentPassLogs<T extends Pick<ILog, 'pass'>>(logs: T[], pass: number | undefined): T[] {
  return logs.filter((log) => (log.pass ?? 1) >= (pass ?? 1));
}

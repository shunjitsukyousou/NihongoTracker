import { minutesText } from '../stem/labels';
import type { ILog } from '../types';
import { plural } from './plural';

interface Again {
  amounts: Pick<ILog, 'episodes' | 'time'>;
  /** How far the log moves the title toward its length. */
  step: number;
  /** What a repeat saves, such as "+1 episode, 24 min". */
  text: string;
}

function repeatEpisodes({ episodes, time }: ILog): Again | null {
  if (!episodes) return null;
  const count = `+${episodes} ${plural(episodes, 'episode', 'episodes')}`;
  return {
    amounts: { episodes, time: time || undefined },
    step: episodes,
    text: time ? `${count}, ${minutesText(time)}` : count,
  };
}

/** The types that one press can log again. The time and the characters of reading change each time. */
const REPEATS: Partial<Record<ILog['type'], (log: ILog) => Again | null>> = {
  anime: repeatEpisodes,
  'tv show': repeatEpisodes,
};

/**
 * What a repeat of the last log saves. `done` counts the current watch, and is undefined when the
 * log belongs to an earlier one. Null when the title has no room for the same amount.
 */
export function sameAgain(log: ILog, done: number | undefined, total: number | null | undefined): Again | null {
  const again = REPEATS[log.type]?.(log);
  if (!again || done === undefined || (total && done + again.step > total)) return null;
  return again;
}

import type { MovePreview } from '../api/moveLogsApi';
import { MEDIA_TYPE_LABELS } from '../constants/labels';
import type { ILog, SearchResultType } from '../types';
import { numberText } from './numberText';
import { plural } from './plural';

/** What stays with the old title after a move. */
export type Leftover = 'program' | 'lists' | 'favorites' | 'forecast';

const LEFTOVERS: Record<Leftover, string> = {
  program: 'linked program',
  lists: 'lists',
  favorites: 'favorites',
  forecast: 'forecast',
};
const AMOUNTS: Record<MovePreview['amounts'][number], string> = {
  time: 'time',
  episodes: 'episodes',
  chars: 'characters',
  pages: 'pages',
};

function joinWords(words: string[], last: 'and' | 'or') {
  if (words.length < 2) return words.join('');
  const comma = words.length > 2 ? ',' : '';
  return `${words.slice(0, -1).join(', ')}${comma} ${last} ${words[words.length - 1]}`;
}

export const logCount = (count: number) => `${numberText(count)} ${plural(count, 'log', 'logs')}`;

/** The data of a title for a new log, which has the names beside the other fields. */
export const titleData = ({ title, ...media }: SearchResultType) => ({ ...media, ...title });

/** Says which types the logs lose, or null when they all keep their type. */
export function typeChangeText({ from }: Pick<MovePreview, 'from'>, type: ILog['type']): string | null {
  const others = from.filter((group) => group.type !== type);
  if (!others.length) return null;
  const old = [...new Set(others.map((group) => MEDIA_TYPE_LABELS[group.type]))];
  const count = others.reduce((sum, group) => sum + group.logs, 0);
  return `The type of ${logCount(count)} changes from ${joinWords(old, 'and')} to ${MEDIA_TYPE_LABELS[type]}. The amounts stay as they are.`;
}

/** Says why no log can move, or null when all of them fit the new type. */
export function misfitText({ logs, misfits, amounts }: Omit<MovePreview, 'from'>, type: ILog['type']): string | null {
  if (!misfits) return null;
  const missing = joinWords(amounts.map((amount) => AMOUNTS[amount]), 'or');
  return `${numberText(misfits)} of ${logCount(logs)} ${plural(misfits, 'has', 'have')} no ${missing}, so these logs cannot become ${MEDIA_TYPE_LABELS[type]}.`;
}

/** Names what stays with the old titles, or null when nothing does. */
export function leftoverText({ from }: Pick<MovePreview, 'from'>): string | null {
  const parts = (Object.keys(LEFTOVERS) as Leftover[]).filter((part) => from.some((group) => group.stays.includes(part)));
  if (!parts.length) return null;
  return `These stay with the old title: ${joinWords(parts.map((part) => LEFTOVERS[part]), 'and')}.`;
}

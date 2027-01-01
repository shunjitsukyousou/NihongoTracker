import type { StemLog } from '../stem/types';
import type { ILog } from '../types';
import { numberText } from './numberText';
import { plural } from './plural';

const amount = (count: number | null | undefined, one: string, many: string) =>
  count ? [`${numberText(count)} ${plural(count, one, many)}`] : [];

/** What a language log counts besides its time, such as "2 episodes". */
export const logAmounts = ({ episodes, pages, chars }: Pick<ILog, 'episodes' | 'pages' | 'chars'>): string[] => [
  ...amount(episodes, 'episode', 'episodes'),
  ...amount(pages, 'page', 'pages'),
  ...amount(chars, 'character', 'characters'),
];

/** The exercises of a STEM log, such as "14 exercises" and "12 right". */
export function exerciseAmounts({ exercises }: Pick<StemLog, 'exercises'>): string[] {
  if (!exercises.length) return [];
  const right = exercises.filter(({ result }) => result === 'right').length;
  return [...amount(exercises.length, 'exercise', 'exercises'), `${right} right`];
}

/** The pages and the lectures or videos of a STEM log. */
export function readingAmounts({ pages, pageCount, units, resource }: StemLog): string[] {
  const isVideo = resource?.kind === 'video';
  return [
    ...amount(pages ? pages.to - pages.from + 1 : pageCount, 'page', 'pages'),
    ...amount(units, isVideo ? 'video' : 'lecture', isVideo ? 'videos' : 'lectures'),
  ];
}

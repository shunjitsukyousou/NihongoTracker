import type { DayItem, StudyDay } from '../api/studyApi';
import type { StemLog } from '../stem/types';
import type { StudyScope } from '../store/studyScope';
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
export const readingAmounts = (log: StemLog): string[] => amountTexts(readingOf(log));

function readingOf({ pages, pageCount, units, resource }: StemLog): Amounts {
  return {
    pages: pages ? pages.to - pages.from + 1 : (pageCount ?? 0),
    [resource?.kind === 'video' ? 'videos' : 'lectures']: units ?? 0,
  };
}

/** What some logs count besides their time. */
type Amounts = Partial<Record<'episodes' | 'pages' | 'chars' | 'exercises' | 'right' | 'videos' | 'lectures', number>>;

const amountTexts = ({ exercises, right, videos, lectures, ...language }: Amounts): string[] => [
  ...logAmounts(language),
  ...(exercises ? [...amount(exercises, 'exercise', 'exercises'), `${numberText(right ?? 0)} right`] : []),
  ...amount(videos, 'video', 'videos'),
  ...amount(lectures, 'lecture', 'lectures'),
];

function sumTexts(parts: Amounts[]): string[] {
  const sum = (field: keyof Amounts) => parts.reduce((total, part) => total + (part[field] ?? 0), 0);
  return amountTexts({
    episodes: sum('episodes'), pages: sum('pages'), chars: sum('chars'),
    exercises: sum('exercises'), right: sum('right'), videos: sum('videos'), lectures: sum('lectures'),
  });
}

/** What a day counts besides its time, such as "3 episodes" and "12,000 characters". */
export const dayAmounts = (day: StudyDay | undefined, scope: StudyScope): string[] =>
  sumTexts([(scope !== 'stem' && day?.languages) || {}, (scope !== 'languages' && day?.stem) || {}]);

/** The same for the logs and the review sessions of a day. */
export const itemAmounts = (items: DayItem[]): string[] =>
  sumTexts(
    items.map(({ side, log, reviews, right }) => {
      if (!log) return { exercises: reviews, right };
      if (side === 'languages') return log as ILog;
      const stem = log as StemLog;
      return { ...readingOf(stem), exercises: stem.exercises.length, right: stem.exercises.filter(({ result }) => result === 'right').length };
    }),
  );

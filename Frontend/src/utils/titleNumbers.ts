import type { DayRule } from '../stem/studyDays';
import type { ILog, IMediaDocument } from '../types';
import { parseDateValue } from './dateInput';
import { effectiveLogMinutes } from './immersionTime';
import { numberText } from './numberText';
import { logsByPass, passName } from './repeats';
import { readingSpeed } from './statsReport';
import { hoursText } from './statsText';
import { getLocale } from './timezone';
import { titleDays } from './titleDays';

export interface TitleNumbers {
  minutes: number;
  chars: number;
  episodes: number;
  pages: number;
  /** The characters per hour. Null without characters and a time. */
  speed: number | null;
  /** The days with a log. */
  days: number;
  firstDay: string | null;
  lastDay: string | null;
}

type CountedLog = Pick<ILog, 'type' | 'date' | 'unknownDate' | 'time' | 'chars' | 'episodes' | 'pages' | 'pass' | 'language'>;

/** What some logs of a title add up to. */
export function titleNumbers(logs: CountedLog[], rule: DayRule): TitleNumbers {
  const sum = (amount: (log: CountedLog) => number | undefined) => logs.reduce((all, log) => all + (amount(log) ?? 0), 0);
  const { days } = titleDays(logs, rule);
  return {
    minutes: sum(effectiveLogMinutes),
    chars: sum(({ chars }) => chars),
    episodes: sum(({ episodes }) => episodes),
    pages: sum(({ pages }) => pages),
    speed: readingSpeed(logs),
    days: days.length,
    firstDay: days[0]?.day ?? null,
    lastDay: days[days.length - 1]?.day ?? null,
  };
}

export interface PassNumbers extends TitleNumbers {
  pass: number;
  /** Only when the title has logs in more than one language. */
  language?: string;
}

/** The numbers of each pass that has logs, the first pass first. */
export function passNumbers(logs: CountedLog[], rule: DayRule): PassNumbers[] {
  return logsByPass(logs).map(({ logs: own, ...pass }) => ({ ...pass, ...titleNumbers(own, rule) }));
}

const DAY = 86_400_000;
/** The days from one day to another, with both of them. The rounding takes the hour of a clock change away. */
const daysFrom = (first: string, last: string) =>
  Math.round((parseDateValue(last)!.getTime() - parseDateValue(first)!.getTime()) / DAY) + 1;

/** Such as "Reread 1 was 42% faster than the first read". Null without a speed in the first pass and a later one,
 * and for a title in more than one language. */
export function passChangeText(type: IMediaDocument['type'], passes: Pick<PassNumbers, 'pass' | 'speed' | 'language'>[]): string | null {
  const read = passes.filter(({ speed }) => speed);
  const [first, last] = [read[0], read[read.length - 1]];
  if (read.length < 2 || first.pass !== 1 || first.language) return null;
  const change = Math.round((last.speed! / first.speed! - 1) * 100);
  const how = change ? `${Math.abs(change)}% ${change > 0 ? 'faster' : 'slower'} than` : 'as fast as';
  return `${passName(type, last.pass)} was ${how} the ${passName(type, 1).toLowerCase()}`;
}

/** The rows of a table with a column for each of the numbers. A row that no column has is left out. */
export function numberRows(columns: TitleNumbers[]): { label: string; values: string[] }[] {
  const day = (value: string | null) =>
    value ? parseDateValue(value)!.toLocaleDateString(getLocale(), { year: 'numeric', month: 'short', day: 'numeric' }) : '';
  const amount = (value: number) => (value > 0 ? numberText(value) : '');
  const rows: [string, (numbers: TitleNumbers) => string][] = [
    ['Time', ({ minutes }) => (minutes > 0 ? hoursText(minutes) : '')],
    ['Characters per hour', ({ speed }) => amount(speed ?? 0)],
    ['Characters', ({ chars }) => amount(chars)],
    ['Episodes', ({ episodes }) => amount(episodes)],
    ['Pages', ({ pages }) => amount(pages)],
    ['Days with a log', ({ days }) => amount(days)],
    ['Days from first to last', ({ firstDay, lastDay }) => amount(firstDay && lastDay ? daysFrom(firstDay, lastDay) : 0)],
    ['First day', ({ firstDay }) => day(firstDay)],
    ['Last day', ({ lastDay }) => day(lastDay)],
  ];
  return rows
    .map(([label, text]) => ({ label, values: columns.map((numbers) => text(numbers) || '-') }))
    .filter(({ values }) => values.some((value) => value !== '-'));
}

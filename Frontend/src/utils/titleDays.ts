import { addDays, dayOf, type DayRule } from '../stem/studyDays';
import type { ILog } from '../types';
import { parseDateValue } from './dateInput';
import { effectiveLogMinutes } from './immersionTime';

export interface TitleDay {
  day: string;
  minutes: number;
  chars: number;
  episodes: number;
  pages: number;
  xp: number;
  /** The passes with a log on this day, the first one first. */
  passes: number[];
}

type DatedLog = Pick<ILog, 'type' | 'date' | 'unknownDate' | 'time' | 'chars' | 'episodes' | 'pages' | 'pass'> & Partial<Pick<ILog, 'xp'>>;

/** The days with a log of a title in order, and the number of logs without a date. */
export function titleDays(logs: DatedLog[], rule: DayRule) {
  const days = new Map<string, TitleDay>();
  let undated = 0;
  for (const log of logs) {
    if (log.unknownDate) {
      undated += 1;
      continue;
    }
    const day = dayOf(log.date, rule);
    const sum = days.get(day) ?? { day, minutes: 0, chars: 0, episodes: 0, pages: 0, xp: 0, passes: [] };
    const pass = log.pass ?? 1;
    days.set(day, {
      day,
      minutes: sum.minutes + effectiveLogMinutes(log),
      chars: sum.chars + (log.chars ?? 0),
      episodes: sum.episodes + (log.episodes ?? 0),
      pages: sum.pages + (log.pages ?? 0),
      xp: sum.xp + (log.xp ?? 0),
      passes: sum.passes.includes(pass) ? sum.passes : [...sum.passes, pass].sort((a, b) => a - b),
    });
  }
  return { days: [...days.values()].sort((a, b) => a.day.localeCompare(b.day)), undated };
}

export interface CalendarMonth {
  /** Such as "2026-12". */
  month: string;
  /** The empty places before the first day. */
  blanks: number;
  days: string[];
}

/** The months that have one of the days. Months without any are left out. */
export function calendarMonths(days: string[], weekStartsOn: 0 | 1): CalendarMonth[] {
  return [...new Set(days.map((day) => day.slice(0, 7)))].map((month) => {
    const first = `${month}-01`;
    const start = parseDateValue(first)!;
    const length = new Date(start.getFullYear(), start.getMonth() + 1, 0).getDate();
    return {
      month,
      blanks: (start.getDay() - weekStartsOn + 7) % 7,
      days: Array.from({ length }, (_, index) => addDays(first, index)),
    };
  });
}

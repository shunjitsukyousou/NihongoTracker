import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useDateFormatting } from '../../hooks/useDateFormatting';
import { useStudy } from '../../hooks/useStudy';
import { useToday } from '../../hooks/useToday';
import { minutesText } from '../../stem/labels';
import { addDays } from '../../stem/studyDays';
import { parseDateValue } from '../../utils/dateInput';
import { dayAmounts } from '../../utils/logAmounts';
import { sideMinutes } from '../../utils/period';
import { getDayKeyInTimezone, getLocale, shiftByDayStart } from '../../utils/timezone';

export interface ActivityEntry {
  key: string;
  /** Null when the day is unknown. */
  date: Date | string | null;
  node: ReactNode;
}

interface ActivityDaysProps {
  entries: ActivityEntry[];
  /** False when the list has another order than the days. */
  hasDays: boolean;
  /** False when a filter hides logs, because the totals of a day count all of them. */
  hasTotals: boolean;
}

/** The entries of the activity below the name and the totals of their day. */
export default function ActivityDays({ entries, hasDays, hasTotals }: ActivityDaysProps) {
  const { today, zone } = useToday();
  const { formatDateOnly } = useDateFormatting();
  const { data: study } = useStudy();
  if (!hasDays) return <div className="p-2 sm:p-3">{entries.map(({ key, node }) => <div key={key}>{node}</div>)}</div>;

  const days = new Map<string, ActivityEntry[]>();
  for (const entry of entries) {
    const day = entry.date ? getDayKeyInTimezone(shiftByDayStart(entry.date, zone.dayStartHour), zone.timezone) : '';
    days.set(day, [...(days.get(day) ?? []), entry]);
  }
  const nameOf = (day: string) => {
    if (day === today) return 'Today';
    if (day === addDays(today, -1)) return 'Yesterday';
    const date = parseDateValue(day)!;
    if (day.slice(0, 4) !== today.slice(0, 4)) return formatDateOnly(date);
    return date.toLocaleDateString(getLocale(), { weekday: 'long', month: 'long', day: 'numeric' });
  };
  const byDay = new Map(study?.days.map((entry) => [entry.day, entry]));
  return [...days].map(([day, items]) => {
    const { both: minutes } = sideMinutes(study?.days ?? [], { from: day, to: day });
    const totals = [...dayAmounts(byDay.get(day), 'both'), ...(minutes > 0 ? [minutesText(minutes)] : [])];
    return (
      <section key={day} aria-label={day ? nameOf(day) : 'Unknown date'}>
        <h3 className="flex justify-between gap-3 bg-base-200 px-4 py-2 text-sm font-semibold tabular-nums sm:px-6">
          {day ? (
            <Link to={`/day?day=${day}`} className="link-hover">
              {nameOf(day)}
            </Link>
          ) : (
            'Unknown date'
          )}
          {day && hasTotals && totals.length > 0 && <span className="text-right font-normal text-base-content/70">{totals.join(' · ')}</span>}
        </h3>
        <div className="p-2 sm:p-3">
          {items.map(({ key, node }) => (
            <div key={key}>{node}</div>
          ))}
        </div>
      </section>
    );
  });
}

import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useDateFormatting } from '../hooks/useDateFormatting';
import { useStudy } from '../hooks/useStudy';
import { useToday } from '../hooks/useToday';
import { minutesText } from '../stem/labels';
import { addDays } from '../stem/studyDays';
import type { StudyScope } from '../store/studyScope';
import { parseDateValue } from '../utils/dateInput';
import { dayAmounts } from '../utils/logAmounts';
import { sideMinutes } from '../utils/period';
import { getDayKeyInTimezone, getLocale, shiftByDayStart } from '../utils/timezone';

export interface ActivityEntry {
  key: string;
  /** Null when the day is unknown. */
  date: Date | string | null;
  node: ReactNode;
}

interface ActivityDayProps {
  label: string;
  heading: ReactNode;
  /** What shows at the right of the heading. */
  aside?: ReactNode;
  children: ReactNode;
}

/** One group of the activity below its heading. */
export function ActivityDay({ label, heading, aside, children }: ActivityDayProps) {
  return (
    <section aria-label={label}>
      <h3 className="flex justify-between gap-3 bg-base-200 px-4 py-2 text-sm font-semibold tabular-nums sm:px-6">
        {heading}
        {aside && <span className="text-right font-normal text-base-content/70">{aside}</span>}
      </h3>
      <div className="p-2 sm:p-3">{children}</div>
    </section>
  );
}

/** A surface that starts with a day. The first heading has no band, because a band there looks like the page behind it. */
export function ActivitySurface({ children }: { children: ReactNode }) {
  return <div className="surface [&>section:first-child>h3]:bg-transparent [&>section:first-child>h3]:pt-4 [&>section:first-child>h3]:pb-0">{children}</div>;
}

interface ActivityDaysProps {
  entries: ActivityEntry[];
  /** False when the list has another order than the days. */
  hasDays?: boolean;
  /** False when a filter hides logs, because the totals of a day count all of them. */
  hasTotals?: boolean;
  /** The side that the totals count. */
  scope?: StudyScope;
}

/** The entries of the activity below the name and the totals of their day, on Home and on the profile. */
export default function ActivityDays({ entries, hasDays = true, hasTotals = true, scope = 'both' }: ActivityDaysProps) {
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
    const minutes = sideMinutes(study?.days ?? [], { from: day, to: day })[scope];
    const totals = [...dayAmounts(byDay.get(day), scope), ...(minutes > 0 ? [minutesText(minutes)] : [])];
    const name = day ? nameOf(day) : 'Unknown date';
    return (
      <ActivityDay
        key={day}
        label={`Entries of ${name}`}
        heading={
          day ? (
            <Link to={`/day?day=${day}`} className="link-hover">
              {name}
            </Link>
          ) : (
            name
          )
        }
        aside={day && hasTotals && totals.join(' · ')}
      >
        {items.map(({ key, node }) => (
          <div key={key}>{node}</div>
        ))}
      </ActivityDay>
    );
  });
}

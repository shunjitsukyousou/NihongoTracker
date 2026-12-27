import { useState } from 'react';
import { CalendarDays } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useTimezone } from '../../hooks/useTimezone';
import { minutesText } from '../../stem/labels';
import { useUserDataStore } from '../../store/userData';
import type { ILog, IMediaDocument } from '../../types';
import { parseDateValue } from '../../utils/dateInput';
import { heatLevel } from '../../utils/heatLevel';
import { plural } from '../../utils/plural';
import { passName, repeatWords } from '../../utils/repeats';
import { calendarMonths, titleDays, type TitleDay } from '../../utils/titleDays';
import { getLocale } from '../../utils/timezone';
import { numberWithCommas } from '../../utils/utils';
import Button from '../ui/Button';
import PictureButton from '../PictureButton';

const SHOWN_MONTHS = 3;
const STRENGTHS = [0, 25, 45, 65, 100];
const FIRST = 'var(--color-primary)';
const AGAIN = 'var(--color-accent)';

const VERBS: Partial<Record<IMediaDocument['type'], string>> = {
  anime: 'watched it',
  movie: 'watched it',
  'tv show': 'watched it',
  video: 'watched it',
  game: 'played it',
};

const mixed = (color: string, level: number) => `color-mix(in oklab, ${color} ${STRENGTHS[level]}%, var(--color-base-300))`;

/** A first read is a square, and a repeat is a circle with another color. A day with both has both colors. */
function lookOf(passes: number[], level: number) {
  if (passes[0] > 1) {
    // Only dark text is clear on the full color.
    return { look: level === 4 ? 'rounded-full text-accent-content' : 'rounded-full', background: mixed(AGAIN, level) };
  }
  if (passes.length === 1) return { look: 'rounded-sm', background: mixed(FIRST, level) };
  const both = Math.min(level, 3);
  return { look: 'rounded-sm', background: `linear-gradient(135deg, ${mixed(FIRST, both)} 50%, ${mixed(AGAIN, both)} 50%)` };
}

const dateText = (day: string, options: Intl.DateTimeFormatOptions) => parseDateValue(day)!.toLocaleDateString(getLocale(), options);
const DATE: Intl.DateTimeFormatOptions = { year: 'numeric', month: 'short', day: 'numeric' };

function hintOf({ day, minutes, chars, episodes, pages, passes }: TitleDay, type: IMediaDocument['type'], isRepeated: boolean) {
  const amounts = [
    minutes > 0 && minutesText(minutes),
    chars > 0 && `${numberWithCommas(chars)} characters`,
    episodes > 0 && `${episodes} ${plural(episodes, 'episode', 'episodes')}`,
    pages > 0 && `${pages} ${plural(pages, 'page', 'pages')}`,
    isRepeated && passes.map((pass) => passName(type, pass)).join(' and '),
  ].filter(Boolean);
  const date = dateText(day, { weekday: 'short', ...DATE });
  return amounts.length ? `${date}: ${amounts.join(', ')}` : date;
}

/** The days on which the owner read, watched, or played a title. */
export default function TitleCalendar({ logs, type }: { logs: ILog[]; type: IMediaDocument['type'] }) {
  const { timezone, dayStartHour } = useTimezone();
  const weekStartsOn = useUserDataStore((state) => state.user?.settings?.weekStartsOn ?? 1);
  const [showsAll, setShowsAll] = useState(false);
  const { days, undated } = titleDays(logs, { timezone, dayStartHour, weekStartsOn });
  if (!logs.length) return null;

  const byDay = new Map(days.map((day) => [day.day, day]));
  const highest = Math.max(1, ...days.map(({ minutes }) => minutes));
  const months = calendarMonths([...byDay.keys()], weekStartsOn);
  const shown = showsAll ? months : months.slice(-SHOWN_MONTHS);
  const words = repeatWords(type);
  const isRepeated = days.some(({ passes }) => passes[passes.length - 1] > 1);
  const title = `When you ${VERBS[type] ?? 'read it'}`;

  return (
    <section className="card surface" aria-label={title}>
      <div className="card-body">
        <div className="flex items-start justify-between gap-3">
          <h2 className="card-title text-xl flex items-center gap-2">
            <CalendarDays className="w-5 h-5" />
            {title}
          </h2>
          <PictureButton title={title} />
        </div>
        {days.length > 0 && (
          <p className="text-sm text-base-content/70">
            {days.length === 1
              ? `1 day, ${dateText(days[0].day, DATE)}`
              : `${days.length} days, from ${dateText(days[0].day, DATE)} to ${dateText(days[days.length - 1].day, DATE)}`}
          </p>
        )}
        <div className="mt-2 flex flex-wrap gap-x-8 gap-y-5">
          {shown.map(({ month, blanks, days: monthDays }) => {
            const name = dateText(`${month}-01`, { month: 'long', year: 'numeric' });
            return (
              <div key={month} role="group" aria-label={name}>
                <h3 className="mb-2 text-sm font-medium">{name}</h3>
                <div className="grid grid-cols-7 gap-1 text-center text-xs tabular-nums">
                  {monthDays.slice(0, 7).map((_, index) => (
                    <span key={index} className="text-base-content/70" aria-hidden="true">
                      {/* January 4 of 2026 is a Sunday. */}
                      {new Date(2026, 0, 4 + weekStartsOn + index).toLocaleDateString(getLocale(), { weekday: 'narrow' })}
                    </span>
                  ))}
                  {Array.from({ length: blanks }, (_, index) => <span key={`blank-${index}`} />)}
                  {monthDays.map((day) => {
                    const read = byDay.get(day);
                    const number = Number(day.slice(8));
                    if (!read)
                      return (
                        <span key={day} className="flex size-7 items-center justify-center text-base-content/70">{number}</span>
                      );
                    const level = Math.max(1, heatLevel(read.minutes, highest));
                    const { look, background } = lookOf(read.passes, level);
                    const hint = hintOf(read, type, isRepeated);
                    return (
                      <Link
                        key={day}
                        to={`/day?day=${day}`}
                        title={hint}
                        aria-label={hint}
                        className={`flex size-7 items-center justify-center font-medium outline-offset-1 hover:outline-2 ${look}`}
                        style={{ background }}
                      >
                        {number}
                      </Link>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
        {(isRepeated || undated > 0) && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-base-content/70">
            {isRepeated && (
              <>
                <span className="flex items-center gap-1.5">
                  <span className="size-3 rounded-sm" style={{ background: FIRST }} aria-hidden="true" />
                  {words.first}
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="size-3 rounded-full" style={{ background: AGAIN }} aria-hidden="true" />
                  {words.done}
                </span>
              </>
            )}
            {undated > 0 && <span>{`${undated} ${plural(undated, 'log has', 'logs have')} no date`}</span>}
          </div>
        )}
        {months.length > SHOWN_MONTHS && (
          <Button size="sm" appearance="ghost" className="-ml-3 self-start" onClick={() => setShowsAll(!showsAll)}>
            {showsAll ? 'Show less' : `Show all ${months.length} months`}
          </Button>
        )}
      </div>
    </section>
  );
}

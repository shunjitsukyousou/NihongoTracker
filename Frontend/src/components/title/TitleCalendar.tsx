import { useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useTimezone } from '../../hooks/useTimezone';
import { minutesText } from '../../stem/labels';
import { useUserDataStore } from '../../store/userData';
import type { ILog, IMediaDocument } from '../../types';
import { parseDateValue } from '../../utils/dateInput';
import { heatLevel } from '../../utils/heatLevel';
import { languageName } from '../../utils/immersionLanguages';
import { plural } from '../../utils/plural';
import { passName, repeatWords } from '../../utils/repeats';
import { calendarMonths, titleDays, type TitleDay } from '../../utils/titleDays';
import { getLocale } from '../../utils/timezone';
import { numberWithCommas } from '../../utils/utils';
import Button from '../ui/Button';
import PictureButton from '../PictureButton';
import NumberTile from './NumberTile';

/** As many rows as fit beside a month. */
const FIRST_DAYS = 7;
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

interface Shown {
  passes: boolean;
  languages: boolean;
}

function amountsOf({ minutes, chars, episodes, pages, passes, languages }: TitleDay, type: IMediaDocument['type'], shown: Shown) {
  return [
    minutes > 0 && minutesText(minutes),
    chars > 0 && `${numberWithCommas(chars)} characters`,
    episodes > 0 && `${episodes} ${plural(episodes, 'episode', 'episodes')}`,
    pages > 0 && `${pages} ${plural(pages, 'page', 'pages')}`,
    shown.passes && passes.map((pass) => passName(type, pass)).join(' and '),
    shown.languages && languages.map(languageName).join(' and '),
  ].filter(Boolean).join(', ');
}

function DayRows({ days, highest, amounts }: { days: TitleDay[]; highest: number; amounts: (day: TitleDay) => string }) {
  return (
    <ul className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 sm:grid-cols-[auto_1fr_auto]">
      {days.map((day) => (
        <li key={day.day} className="col-span-full grid grid-cols-subgrid">
          <Link
            to={`/day?day=${day.day}`}
            className="col-span-full grid grid-cols-subgrid items-center rounded-field py-1 text-sm hover:bg-base-300"
          >
            <span className="whitespace-nowrap">{dateText(day.day, { weekday: 'short', month: 'short', day: 'numeric' })}</span>
            <span className="h-2 overflow-hidden rounded-full bg-base-300" aria-hidden="true">
              <span
                className="block h-full rounded-full"
                style={{ width: `${(day.minutes / highest) * 100}%`, background: lookOf(day.passes, 4).background }}
              />
            </span>
            <span className="col-span-full text-base-content/70 sm:col-span-1 sm:text-right">{amounts(day)}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** The days on which the owner read, watched, or played a title. */
export default function TitleCalendar({ logs, type }: { logs: ILog[]; type: IMediaDocument['type'] }) {
  const { timezone, dayStartHour } = useTimezone();
  const weekStartsOn = useUserDataStore((state) => state.user?.settings?.weekStartsOn ?? 1);
  const [showsAll, setShowsAll] = useState(false);
  /** Without a choice, the last month shows. */
  const [chosen, setChosen] = useState<string>();
  const { days, undated } = titleDays(logs, { timezone, dayStartHour, weekStartsOn });
  if (!logs.length) return null;

  const byDay = new Map(days.map((day) => [day.day, day]));
  const highest = Math.max(1, ...days.map(({ minutes }) => minutes));
  const months = calendarMonths([...byDay.keys()], weekStartsOn);
  const found = months.findIndex(({ month }) => month === chosen);
  const place = found < 0 ? months.length - 1 : found;
  const shown = months[place];
  const monthDays = days.filter(({ day }) => day.startsWith(shown.month));
  const total = days.reduce((sum, { minutes }) => sum + minutes, 0);
  const longest = days.reduce<TitleDay | undefined>((best, day) => (best && best.minutes >= day.minutes ? best : day), undefined);
  const words = repeatWords(type);
  const isRepeated = days.some(({ passes }) => passes[passes.length - 1] > 1);
  const hasLanguages = new Set(days.flatMap(({ languages }) => languages)).size > 1;
  const amounts = (day: TitleDay) => amountsOf(day, type, { passes: isRepeated, languages: hasLanguages });
  const monthName = shown ? dateText(`${shown.month}-01`, { month: 'long', year: 'numeric' }) : '';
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
        {days.length === 1 && <DayRows days={days} highest={highest} amounts={amounts} />}
        {days.length > 1 && (
          <div className="mt-2 grid gap-6 md:grid-cols-[auto_1fr] md:gap-10">
            <div role="group" aria-label={monthName} className="justify-self-center md:justify-self-start">
              <div className="mb-2 flex h-8 items-center justify-between">
                <h3 className="text-sm font-medium">{monthName}</h3>
                {months.length > 1 && (
                  <div className="flex">
                    <Button size="sm" appearance="ghost" shape="square" aria-label="Earlier month" disabled={place === 0} onClick={() => setChosen(months[place - 1].month)}>
                      <ChevronLeft className="size-4" />
                    </Button>
                    <Button size="sm" appearance="ghost" shape="square" aria-label="Later month" disabled={place === months.length - 1} onClick={() => setChosen(months[place + 1].month)}>
                      <ChevronRight className="size-4" />
                    </Button>
                  </div>
                )}
              </div>
              <div className="grid grid-cols-7 gap-1 text-center text-xs tabular-nums">
                {shown.days.slice(0, 7).map((_, index) => (
                  <span key={index} className="text-base-content/70" aria-hidden="true">
                    {/* January 4 of 2026 is a Sunday. */}
                    {new Date(2026, 0, 4 + weekStartsOn + index).toLocaleDateString(getLocale(), { weekday: 'narrow' })}
                  </span>
                ))}
                {Array.from({ length: shown.blanks }, (_, index) => <span key={`blank-${index}`} />)}
                {shown.days.map((day) => {
                  const read = byDay.get(day);
                  const number = Number(day.slice(8));
                  if (!read) return <span key={day} className="flex size-8 items-center justify-center text-base-content/70">{number}</span>;
                  const { look, background } = lookOf(read.passes, Math.max(1, heatLevel(read.minutes, highest)));
                  const hint = [dateText(day, { weekday: 'short', ...DATE }), amounts(read)].filter(Boolean).join(': ');
                  return (
                    <Link
                      key={day}
                      to={`/day?day=${day}`}
                      title={hint}
                      aria-label={hint}
                      className={`flex size-8 items-center justify-center font-medium outline-offset-1 hover:outline-2 ${look}`}
                      style={{ background }}
                    >
                      {number}
                    </Link>
                  );
                })}
              </div>
            </div>
            <div className="min-w-0 space-y-4">
              {total > 0 && longest && (
                <div className="grid grid-cols-2 gap-3 max-sm:*:last:col-span-2 sm:grid-cols-3">
                  <NumberTile label="Days" value={days.length} />
                  <NumberTile label="On an average day" value={minutesText(Math.round(total / days.length))} />
                  <NumberTile label="Longest day" value={minutesText(longest.minutes)}>{dateText(longest.day, DATE)}</NumberTile>
                </div>
              )}
              <DayRows days={showsAll ? monthDays : monthDays.slice(0, FIRST_DAYS)} highest={highest} amounts={amounts} />
              {monthDays.length > FIRST_DAYS && (
                <Button size="sm" appearance="ghost" onClick={() => setShowsAll(!showsAll)}>
                  {showsAll ? 'Show less' : `Show all ${monthDays.length} days`}
                </Button>
              )}
            </div>
          </div>
        )}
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
      </div>
    </section>
  );
}

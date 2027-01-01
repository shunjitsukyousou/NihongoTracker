import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { StudyDay } from '../../api/studyApi';
import { useEscape } from '../../hooks/useEscape';
import { dayStudyQuery, useStudy } from '../../hooks/useStudy';
import { useImmersionLanguages } from '../../hooks/useLogLanguage';
import { minutesText } from '../../stem/labels';
import { addDays } from '../../stem/studyDays';
import type { IUserCustomization } from '../../types';
import { getHeatmapCellColor } from '../../utils/customization';
import { parseDateValue } from '../../utils/dateInput';
import { heatLevel } from '../../utils/heatLevel';
import { languageName } from '../../utils/immersionLanguages';
import { calendarWeeks, monthLabels } from '../../utils/studyCalendar';
import { languagesOfDays } from '../../utils/studyLanguage';
import { getLocale } from '../../utils/timezone';
import LanguageDot from '../LanguageDot';
import PictureButton from '../PictureButton';
import QueryError from '../ui/QueryError';
import DayCard from './DayCard';

const WEEKS = 52;
const EDGE = 8;
const CARD_WIDTH = 400;
const PREVIEW_WIDTH = 220;
/** The days that the arrow keys move. A column has one week. */
const STEPS: Record<string, number> = { ArrowLeft: -7, ArrowRight: 7, ArrowUp: -1, ArrowDown: 1 };

type Accent = Pick<IUserCustomization, 'profileAccent' | 'accentColor'>;

interface Place {
  day: string;
  style: CSSProperties;
}

const minutesOf = (day?: StudyDay) => (day?.languages?.minutes ?? 0) + (day?.stem?.minutes ?? 0);

// toLocaleDateString makes a new formatter for each call, which is slow for a year of squares.
const DAY_NAME = new Intl.DateTimeFormat(getLocale(), { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });

/** Such as "Thursday, December 31, 2026 (today)". */
function dayName(day: string, today: string) {
  const name = DAY_NAME.format(parseDateValue(day)!);
  return day === today ? `${name} (today)` : name;
}

/** The study of the last 52 weeks. A square shows its time under the pointer, and a press opens all logs of the day. */
export default function StudyCalendar({ accent }: { accent?: Accent }) {
  const { data, isError, error, isFetching, refetch } = useStudy();
  const queryClient = useQueryClient();
  const frame = useRef<HTMLElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const [preview, setPreview] = useState<Place | null>(null);
  const [opened, setOpened] = useState<Place | null>(null);
  /** The square that Tab reaches. The arrow keys move it. */
  const [reached, setReached] = useState<string | null>(null);

  const today = data?.today;
  const weeks = useMemo(() => (today ? calendarWeeks(today, WEEKS) : []), [today]);
  const byDay = useMemo(() => new Map(data?.days.map((day) => [day.day, day])), [data]);

  // A narrow window starts at the newest week.
  useLayoutEffect(() => {
    if (scroller.current) scroller.current.scrollLeft = scroller.current.scrollWidth;
  }, [today]);

  const close = () => setOpened(null);
  useEscape(() => {
    const day = opened?.day;
    close();
    frame.current?.querySelector<HTMLElement>(`[data-day="${day}"]`)?.focus();
  }, Boolean(opened));
  useEffect(() => {
    if (!opened) return undefined;
    const onPointerDown = ({ target }: PointerEvent) => {
      if (!frame.current?.contains(target as Node)) setOpened(null);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [opened]);

  if (!data || !today)
    return isError ? (
      <QueryError error={error} onRetry={() => void refetch()} retrying={isFetching} />
    ) : (
      <div className="skeleton h-44 rounded-box" />
    );

  /** Below the square and inside the panel. */
  const placeOf = (day: string, square: HTMLElement, size: number): Place => {
    const box = frame.current!.getBoundingClientRect();
    const { left, width, bottom } = square.getBoundingClientRect();
    const cardWidth = Math.min(size, box.width - 2 * EDGE);
    const middle = left - box.left + width / 2 - cardWidth / 2;
    return {
      day,
      style: { width: cardWidth, top: bottom - box.top + EDGE, left: Math.max(EDGE, Math.min(middle, box.width - cardWidth - EDGE)) },
    };
  };
  const move = (event: KeyboardEvent, day: string) => {
    const step = STEPS[event.key];
    const next = step && frame.current?.querySelector<HTMLElement>(`[data-day="${addDays(day, step)}"]`);
    if (!next) return;
    event.preventDefault();
    setReached(next.dataset.day!);
    next.focus();
  };
  const toggle = (day: string, square: HTMLElement) => {
    setReached(day);
    setOpened((open) => (open?.day === day ? null : placeOf(day, square, CARD_WIDTH)));
  };
  const shown = opened ? null : preview;

  return (
    <section ref={frame} data-picture className="relative space-y-3" aria-label="Study activity">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <h2 className="text-lg font-semibold">Study activity</h2>
        <div className="flex items-center gap-1 text-xs text-base-content/70">
          <span className="mr-1">Less</span>
          {[0, 1, 2, 3, 4].map((level) => (
            <span key={level} className="h-3 w-3 rounded-xs" style={{ backgroundColor: getHeatmapCellColor(accent, level) }} aria-hidden="true" />
          ))}
          <span className="ml-1">More</span>
          <PictureButton title="Study activity" details={['Languages and STEM', 'Last 52 weeks']} className="ml-2" />
        </div>
      </div>
      <div ref={scroller} className="overflow-x-auto">
        <div className="min-w-[43.75rem] p-1">
          <div className="grid h-5 grid-cols-[repeat(52,minmax(0,1fr))] gap-[3px] text-xs text-base-content/70" aria-hidden="true">
            {monthLabels(weeks).map(({ week, name }) => (
              <span key={week} className="row-start-1 whitespace-nowrap" style={{ gridColumnStart: week + 1 }}>
                {name}
              </span>
            ))}
          </div>
          <Squares
            weeks={weeks}
            byDay={byDay}
            today={today}
            accent={accent}
            reached={reached ?? today}
            openedDay={opened?.day}
            onPreview={(day, square) => setPreview(placeOf(day, square, PREVIEW_WIDTH))}
            onLeave={() => setPreview(null)}
            onMove={move}
            onPointerDown={(day) => void queryClient.prefetchQuery(dayStudyQuery(day))}
            onPress={toggle}
          />
        </div>
      </div>
      {shown && <DayPreview name={dayName(shown.day, today)} day={byDay.get(shown.day)} style={shown.style} />}
      {opened && <DayCard key={opened.day} day={opened.day} name={dayName(opened.day, today)} style={opened.style} onClose={close} />}
    </section>
  );
}

interface SquaresProps {
  weeks: (string | null)[][];
  byDay: Map<string, StudyDay>;
  today: string;
  accent?: Accent;
  reached: string;
  openedDay?: string;
  onPreview: (day: string, square: HTMLElement) => void;
  onLeave: () => void;
  onMove: (event: KeyboardEvent, day: string) => void;
  /** Comes before the press ends, so the logs of the day can load in this time. */
  onPointerDown: (day: string) => void;
  onPress: (day: string, square: HTMLElement) => void;
}

/** Apart from the preview, so that a move of the pointer does not render a year of squares again. */
function Squares({ weeks, byDay, today, accent, reached, openedDay, onPreview, onLeave, onMove, onPointerDown, onPress }: SquaresProps) {
  const days = weeks.flat();
  const highest = Math.max(1, ...days.map((day) => (day ? minutesOf(byDay.get(day)) : 0)));
  return (
    <div className="grid grid-flow-col grid-cols-[repeat(52,minmax(0,1fr))] grid-rows-7 gap-[3px]" role="group" aria-label="Days">
      {days.map((day, index) => {
        if (!day) return <span key={index} />;
        const minutes = minutesOf(byDay.get(day));
        return (
          <button
            key={day}
            type="button"
            data-day={day}
            tabIndex={day === reached ? 0 : -1}
            aria-label={`${dayName(day, today)}: ${minutes ? minutesText(minutes) : 'No study'}`}
            aria-expanded={openedDay === day}
            className={`aspect-square w-full cursor-pointer rounded-xs hover:outline-2 hover:outline-base-content/60 focus-visible:outline-2 focus-visible:outline-base-content ${
              day === today || day === openedDay ? 'ring-1 ring-base-content ring-offset-1 ring-offset-base-100' : ''
            }`}
            style={{ backgroundColor: getHeatmapCellColor(accent, heatLevel(minutes, highest)) }}
            onPointerEnter={(event) => {
              if (event.pointerType === 'mouse') onPreview(day, event.currentTarget);
            }}
            onPointerLeave={onLeave}
            onFocus={(event) => {
              if (event.currentTarget.matches(':focus-visible')) onPreview(day, event.currentTarget);
            }}
            onBlur={onLeave}
            onKeyDown={(event) => onMove(event, day)}
            onPointerDown={() => onPointerDown(day)}
            onClick={(event) => onPress(day, event.currentTarget)}
          />
        );
      })}
    </div>
  );
}

function DayPreview({ name, day, style }: { name: string; day?: StudyDay; style: CSSProperties }) {
  const learned = useImmersionLanguages();
  const codes = day ? languagesOfDays([day], learned) : [];
  const total = minutesOf(day);
  const stem = day?.stem?.minutes ?? 0;
  return (
    // The label of the square says the day and the time to a screen reader.
    <div aria-hidden="true" data-no-picture data-testid="day-preview" className="surface-raised pointer-events-none absolute z-20 px-3.5 py-3 text-sm tabular-nums" style={style}>
      <p className="text-xs text-base-content/70">{name}</p>
      <p className="text-lg font-semibold">{total ? minutesText(total) : 'No study'}</p>
      {codes.map((code) => (
        <p key={code} className="mt-1 flex items-center gap-2">
          <LanguageDot code={code} />
          <span className="flex-1">{languageName(code)}</span>
          {minutesText(day!.byLanguage![code].minutes)}
        </p>
      ))}
      {stem > 0 && (
        <p className="mt-1 flex items-center gap-2">
          <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-accent" />
          <span className="flex-1">STEM</span>
          {minutesText(stem)}
        </p>
      )}
    </div>
  );
}

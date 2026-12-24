import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, GraduationCap, Repeat } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { getDayStudyFn, type DayItem, type DayStudy } from '../api/studyApi';
import StudyScopeSwitch from '../components/StudyScopeSwitch';
import Button from '../components/ui/Button';
import DatePickerInput from '../components/ui/DatePickerInput';
import PageContainer from '../components/ui/PageContainer';
import QueryError from '../components/ui/QueryError';
import { MEDIA_TYPE_LABELS } from '../constants/labels';
import { mediaTypeConfig } from '../constants/mediaTypeConfig';
import { useDateFormatting } from '../hooks/useDateFormatting';
import { useTimezone } from '../hooks/useTimezone';
import { minutesText } from '../stem/labels';
import { logTitle } from '../stem/logText';
import { useStemTopics } from '../stem/queries';
import { addDays, dayOf } from '../stem/studyDays';
import type { TopicTree } from '../stem/topicTree';
import type { StemLog } from '../stem/types';
import { useStudyScope } from '../store/studyScope';
import type { ILog } from '../types';
import { parseDateValue } from '../utils/dateInput';
import { planDay, type DayBlock } from '../utils/dayBlocks';
import { logLanguage } from '../utils/immersionLanguages';
import { KEEP_SCROLL } from '../utils/keepScroll';
import { getMediaDisplayTitle, textLang } from '../utils/mediaTitle';
import { plural } from '../utils/plural';
import { getLocale } from '../utils/timezone';

const HOUR_HEIGHT = 64;
const BLOCK_HEIGHT = 26;
const SHORTEST = (BLOCK_HEIGHT / HOUR_HEIGHT) * 60;
/** A block needs this height for two lines. */
const TWO_LINES = 44;
const HOUR = 3_600_000;

interface Shown {
  title: string;
  lang?: string;
  label: string;
  to?: string;
  icon: ReactNode;
  bar: string;
  fill: string;
}

function shownLog(log: ILog): Shown {
  const { media, type, description } = log;
  const label = MEDIA_TYPE_LABELS[type];
  const { icon: Icon, color, bgColor, accentColor } = mediaTypeConfig(type);
  const title = getMediaDisplayTitle(media, log.mediaTitle || description || label);
  return {
    title,
    lang: textLang(title, media?.originalLanguage || logLanguage(log)),
    label,
    to: media?.contentId ? `/${encodeURIComponent(media.type ?? type)}/${encodeURIComponent(media.contentId)}` : undefined,
    icon: <Icon className={`h-4 w-4 shrink-0 ${color}`} aria-hidden="true" />,
    bar: accentColor,
    fill: bgColor,
  };
}

const STEM = { bar: 'bg-accent', fill: 'bg-accent/10' };

function shownStem(log: StemLog, tree: TopicTree): Shown {
  const { resource } = log;
  return {
    ...STEM,
    title: logTitle(log, tree),
    label: 'STEM',
    to: resource && !resource.deleted ? `/stem/resources/${resource._id}` : undefined,
    icon: <GraduationCap className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />,
  };
}

function shown(item: DayItem, tree: TopicTree): Shown {
  if (!item.log)
    return {
      ...STEM,
      title: `${item.reviews} ${plural(item.reviews ?? 0, 'review', 'reviews')}, ${item.right} right`,
      label: 'Reviews',
      to: '/stem/reviews',
      icon: <Repeat className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />,
    };
  return item.side === 'stem' ? shownStem(item.log as StemLog, tree) : shownLog(item.log as ILog);
}

/** One day from morning to night, with the times of reading, watching, study, and reviews. */
export default function DayScreen() {
  const [params, setParams] = useSearchParams();
  const { timezone, dayStartHour } = useTimezone();
  const scope = useStudyScope();
  const { tree } = useStemTopics(scope !== 'languages');
  const today = dayOf(new Date(), { timezone, dayStartHour, weekStartsOn: 1 });
  const asked = params.get('day') ?? '';
  const day = parseDateValue(asked) && asked <= today ? asked : today;
  const { data, isError, error, isFetching, refetch } = useQuery({
    queryKey: ['study', 'day', day],
    queryFn: () => getDayStudyFn(day),
    placeholderData: keepPreviousData,
    // Logs can arrive from the other computers through the sync, so read again after a minute.
    staleTime: 60_000,
  });
  const choose = (next: string) => setParams(next && next < today ? { day: next } : {}, KEEP_SCROLL);

  return (
    <PageContainer width="md" className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">
          {parseDateValue(day)!.toLocaleDateString(getLocale(), { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}
        </h1>
        <StudyScopeSwitch />
      </div>
      <div className="flex items-center gap-2">
        <Button size="sm" appearance="ghost" shape="square" aria-label="Previous day" onClick={() => choose(addDays(day, -1))}>
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
        </Button>
        <DatePickerInput size="sm" ariaLabel="Day" className="w-44" value={day} max={today} onChange={choose} />
        <Button size="sm" appearance="ghost" shape="square" aria-label="Next day" disabled={day === today} onClick={() => choose(addDays(day, 1))}>
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </Button>
        {day !== today && (
          <Button size="sm" onClick={() => choose(today)}>
            Today
          </Button>
        )}
      </div>
      {data ? (
        <DayView day={data} items={data.items.filter(({ side }) => scope === 'both' || side === scope)} tree={tree} />
      ) : isError ? (
        <QueryError error={error} onRetry={() => void refetch()} retrying={isFetching} />
      ) : (
        <div className="skeleton h-96 rounded-box" />
      )}
    </PageContainer>
  );
}

function DayView({ day, items, tree }: { day: DayStudy; items: DayItem[]; tree: TopicTree }) {
  const { formatTime } = useDateFormatting();
  const { blocks, hours, others } = planDay(items, day.from, day.to, SHORTEST);
  if (!items.length) return <p className="surface px-4 py-8 text-center text-base-content/70">Nothing logged on this day</p>;
  const start = Date.parse(day.from);
  const rows = Array.from({ length: hours.last - hours.first + 1 }, (_, index) => hours.first + index);
  return (
    <>
      {blocks.length > 0 && (
        <section className="surface p-4" aria-label="Times of the day">
          {/* The first and the last hour need room for half of their text. */}
          <div className="relative my-2" style={{ height: (hours.last - hours.first) * HOUR_HEIGHT }}>
            {rows.map((hour, index) => (
              <div key={hour} className="absolute inset-x-0 flex items-center gap-2" style={{ top: index * HOUR_HEIGHT }} aria-hidden="true">
                <span className="w-16 shrink-0 -translate-y-1/2 text-right text-xs text-base-content/70 tabular-nums">
                  {formatTime(new Date(start + hour * HOUR))}
                </span>
                <div className="h-px flex-1 -translate-y-1/2 bg-base-300" />
              </div>
            ))}
            <ol className="absolute inset-y-0 right-0 left-18">
              {blocks.map((block, index) => (
                <Block key={index} block={block} firstHour={hours.first} view={shown(block.item, tree)} />
              ))}
            </ol>
          </div>
        </section>
      )}
      {others.length > 0 && (
        <section className="space-y-3" aria-label="Without a start and an end">
          <h2 className="text-xl font-semibold">Without a start and an end</h2>
          <ul className="surface divide-y divide-base-300 px-4">
            {others.map((item, index) => {
              const view = shown(item, tree);
              const note = [view.title === view.label ? null : view.label, item.savedAt && `saved at ${formatTime(item.savedAt)}`];
              return (
                <li key={index} className="flex items-center gap-3 py-2.5">
                  {view.icon}
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">
                      <TitleLink view={view} />
                    </p>
                    <p className="text-sm text-base-content/70 tabular-nums">{note.filter(Boolean).join(', ')}</p>
                  </div>
                  {item.minutes > 0 && <p className="shrink-0 font-semibold tabular-nums">{minutesText(item.minutes)}</p>}
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </>
  );
}

function TitleLink({ view: { title, lang, to }, className = '' }: { view: Shown; className?: string }) {
  if (!to) return <span lang={lang}>{title}</span>;
  return (
    <Link to={to} lang={lang} className={`hover:underline ${className}`}>
      {title}
    </Link>
  );
}

function Block({ block, firstHour, view }: { block: DayBlock; firstHour: number; view: Shown }) {
  const { formatTime } = useDateFormatting();
  const { item, start, end, lane, lanes } = block;
  const height = Math.max(BLOCK_HEIGHT, ((end - start) / 60) * HOUR_HEIGHT);
  const isTall = height >= TWO_LINES;
  // A log can have breaks, so its time can be shorter than the time between both moments.
  const times = `${formatTime(item.startedAt!)} to ${formatTime(item.endedAt!)}, ${minutesText(item.minutes)}`;
  return (
    <li
      className="absolute pr-1 pb-0.5"
      style={{
        top: (start / 60 - firstHour) * HOUR_HEIGHT,
        height,
        left: `${(lane / lanes) * 100}%`,
        width: `${100 / lanes}%`,
      }}
      title={`${view.title}: ${times}`}
    >
      {/* The page color below the tint hides the lines of the hours. */}
      <div className="relative flex h-full overflow-hidden rounded-field bg-base-100">
        <div className={`w-1 shrink-0 ${view.bar}`} aria-hidden="true" />
        <div className={`min-w-0 flex-1 px-2 ${view.fill} ${isTall ? 'py-1' : 'flex items-center gap-2'}`}>
          <p className={`flex min-w-1/2 items-center gap-1.5 text-sm font-medium ${isTall ? '' : 'flex-1'}`}>
            {view.icon}
            <span className="truncate">
              <TitleLink view={view} className="after:absolute after:inset-0" />
            </span>
          </p>
          <p className="min-w-0 truncate text-xs text-base-content/70 tabular-nums">
            <span className="sr-only">{view.label}, </span>
            {times}
          </p>
        </div>
      </div>
    </li>
  );
}

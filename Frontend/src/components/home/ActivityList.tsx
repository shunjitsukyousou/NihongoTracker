import type { ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Award } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getActivityFeedFn } from '../../api/activitiesApi';
import { getStemLogsFn } from '../../api/stemApi';
import { MEDIA_TYPE_LABELS } from '../../constants/labels';
import { useDateFormatting } from '../../hooks/useDateFormatting';
import { useStudy } from '../../hooks/useStudy';
import { useTimezone } from '../../hooks/useTimezone';
import ResourceCover from '../../stem/components/ResourceCover';
import { minutesText } from '../../stem/labels';
import { logTitle } from '../../stem/logText';
import { useStemTopics } from '../../stem/queries';
import { stemKeys } from '../../stem/queryKeys';
import { addDays, dayOf } from '../../stem/studyDays';
import type { TopicTree } from '../../stem/topicTree';
import type { StemLog } from '../../stem/types';
import { useStudyScope } from '../../store/studyScope';
import { useUserDataStore } from '../../store/userData';
import type { ILog, ISocialActivity } from '../../types';
import { parseDateValue } from '../../utils/dateInput';
import { logLanguage } from '../../utils/immersionLanguages';
import { getMediaDisplayTitle, textLang } from '../../utils/mediaTitle';
import { mixLogs, type Mixed } from '../../utils/mixLogs';
import { numberText } from '../../utils/numberText';
import { sideMinutes } from '../../utils/period';
import { plural } from '../../utils/plural';
import { getLocale } from '../../utils/timezone';
import QueryError from '../ui/QueryError';
import HomeSection from './HomeSection';
import MediaCover from './MediaCover';

const LIMIT = 10;
const COVER = 'h-16 w-11';

type Entry = Mixed<ISocialActivity, StemLog>;

const dateOf = ({ side, item }: Entry) => (side === 'first' ? item.occurredAt : item.date);

/** The newest logs and achievements, one line for each, with the time of each day. */
export default function ActivityList() {
  const username = useUserDataStore((state) => state.user?.username);
  const scope = useStudyScope();
  const { timezone, dayStartHour } = useTimezone();
  const { formatDateOnly } = useDateFormatting();
  const [hasLanguages, hasStem] = [scope !== 'stem', scope !== 'languages'];
  const { data: study } = useStudy();
  const { tree } = useStemTopics(hasStem);
  const feed = useQuery({
    queryKey: ['socialActivities', 'home'],
    queryFn: () => getActivityFeedFn({ scope: 'global', limit: LIMIT }),
    // Logs can arrive from the other computers through the sync, so read again after a minute.
    staleTime: 60_000,
    enabled: hasLanguages,
  });
  const stem = useQuery({
    queryKey: stemKeys.logs({ limit: LIMIT }),
    queryFn: () => getStemLogsFn({ limit: LIMIT }),
    enabled: hasStem,
  });
  const used = [...(hasLanguages ? [feed] : []), ...(hasStem ? [stem] : [])];
  const failed = used.find((query) => query.isError && !query.data);

  const rule = { timezone, dayStartHour, weekStartsOn: 1 as const };
  const today = dayOf(new Date(), rule);
  const dayTitle = (day: string) => {
    if (day === today) return 'Today';
    if (day === addDays(today, -1)) return 'Yesterday';
    if (day > addDays(today, -7) && day < today) return parseDateValue(day)!.toLocaleDateString(getLocale(), { weekday: 'long' });
    return formatDateOnly(parseDateValue(day)!);
  };
  const minutesOf = (day: string) => {
    const sides = sideMinutes(study?.days ?? [], { from: day, to: day });
    return sides[scope];
  };

  const content = () => {
    if (failed) return <QueryError error={failed.error} onRetry={() => void failed.refetch()} retrying={failed.isFetching} />;
    if (used.some((query) => !query.data)) return <div className="skeleton h-96 rounded-box" />;
    const { items } = mixLogs(
      { items: hasLanguages ? (feed.data?.activities ?? []) : [], dateOf: (item) => item.occurredAt, hasMore: false },
      { items: hasStem ? (stem.data?.logs ?? []) : [], dateOf: (log) => log.date, hasMore: false }
    );
    if (!items.length) return <p className="surface px-4 py-8 text-center text-base-content/70">Nothing logged yet</p>;
    const days = new Map<string, Entry[]>();
    for (const entry of items.slice(0, LIMIT)) {
      const day = dayOf(dateOf(entry), rule);
      days.set(day, [...(days.get(day) ?? []), entry]);
    }
    return (
      <div className="surface px-4 pb-2 sm:px-5">
        {[...days].map(([day, entries]) => {
          const minutes = minutesOf(day);
          return (
            <section key={day}>
              <h3 className="flex justify-between gap-3 pt-4 pb-2 text-sm font-semibold text-base-content/70 tabular-nums">
                <Link to={day < today ? `/day?day=${day}` : '/day'} className="link-hover">
                  {dayTitle(day)}
                </Link>
                {minutes > 0 && <span>{minutesText(minutes)}</span>}
              </h3>
              <ul className="divide-y divide-base-300 border-t border-base-300">
                {entries.map((entry) => (
                  <li key={`${entry.side}:${entry.item._id}`}>
                    {entry.side === 'second' ? (
                      <StemRow log={entry.item} tree={tree} />
                    ) : entry.item.log ? (
                      <LogRow log={entry.item.log} />
                    ) : (
                      <OtherRow activity={entry.item} />
                    )}
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    );
  };

  return (
    <HomeSection
      title="Activity"
      action={
        <Link to={scope === 'stem' ? '/stem/logs' : `/user/${username}`} className="link-hover text-sm text-base-content/70">
          See all
        </Link>
      }
    >
      {content()}
    </HomeSection>
  );
}

interface RowProps {
  cover: ReactNode;
  title: string;
  lang?: string;
  to?: string;
  note: string;
  minutes?: number | null;
  xp?: number;
}

function Row({ cover, title, lang, to, note, minutes, xp }: RowProps) {
  return (
    <article className="relative flex items-center gap-3 py-2.5" aria-label={title}>
      {cover}
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium" lang={lang}>
          {to ? (
            // The link covers the row, so the cover opens the page too.
            <Link to={to} className="after:absolute after:inset-0 hover:underline">
              {title}
            </Link>
          ) : (
            title
          )}
        </p>
        {note && <p className="truncate text-sm text-base-content/70 tabular-nums">{note}</p>}
      </div>
      <div className="shrink-0 text-right tabular-nums">
        {Boolean(minutes) && <p className="font-semibold">{minutesText(minutes!)}</p>}
        {Boolean(xp) && <p className="text-sm text-base-content/70">{numberText(xp!)} XP</p>}
      </div>
    </article>
  );
}

const amount = (count: number | null | undefined, one: string, many: string) =>
  count ? `${numberText(count)} ${plural(count, one, many)}` : null;

export function LogRow({ log }: { log: ILog }) {
  const { media, type, description } = log;
  const label = MEDIA_TYPE_LABELS[type];
  const title = getMediaDisplayTitle(media, log.mediaTitle || description || label);
  const note = [
    title === label ? null : label,
    amount(log.episodes, 'episode', 'episodes'),
    amount(log.pages, 'page', 'pages'),
    amount(log.chars, 'character', 'characters'),
  ];
  return (
    <Row
      cover={<MediaCover type={type} media={media} className={COVER} />}
      title={title}
      lang={textLang(title, media?.originalLanguage || logLanguage(log))}
      to={media?.contentId ? `/${encodeURIComponent(media.type ?? type)}/${encodeURIComponent(media.contentId)}` : undefined}
      note={note.filter(Boolean).join(', ')}
      minutes={log.time}
      xp={log.xp}
    />
  );
}

export function StemRow({ log, tree }: { log: StemLog; tree: TopicTree }) {
  const { resource, exercises } = log;
  const right = exercises.filter(({ result }) => result === 'right').length;
  const note = [...log.sectionNames, amount(exercises.length, 'exercise', 'exercises'), exercises.length > 0 && `${right} right`];
  return (
    <Row
      cover={<ResourceCover kind={resource?.kind ?? 'other'} image={resource?.image ?? null} className={COVER} />}
      title={logTitle(log, tree)}
      to={resource && !resource.deleted ? `/stem/resources/${resource._id}` : undefined}
      note={note.filter(Boolean).join(', ')}
      minutes={log.minutes}
      xp={log.xp}
    />
  );
}

/** An achievement, or an entry whose log is gone. */
function OtherRow({ activity }: { activity: ISocialActivity }) {
  const text = (key: string) => {
    const value = activity.metadata?.[key];
    return typeof value === 'string' ? value : '';
  };
  const isAchievement = activity.type === 'achievement_unlocked';
  return (
    <Row
      cover={
        <div className={`flex shrink-0 items-center justify-center rounded-field bg-warning/15 ${COVER}`}>
          <Award className="h-5 w-5 text-warning" aria-hidden="true" />
        </div>
      }
      title={text('name') || text('mediaTitle') || text('description') || 'Update'}
      note={isAchievement ? 'Achievement' : ''}
    />
  );
}

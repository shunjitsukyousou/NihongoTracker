import { useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { EyeOff, Settings2, Timer } from 'lucide-react';
import { Link } from 'react-router-dom';
import { toast } from 'react-toastify';
import { getStemResourceFn } from '../../api/stemApi';
import { getRecentLogsFn, getUserFn, hideRecentMediaFn } from '../../api/trackerApi';
import { MEDIA_TYPE_LABELS } from '../../constants/labels';
import { useDateFormatting } from '../../hooks/useDateFormatting';
import { useStartSession } from '../../hooks/useStartSession';
import NewResourceButton from '../../stem/components/NewResourceButton';
import ResourceCover from '../../stem/components/ResourceCover';
import { KIND_LABELS, minutesText } from '../../stem/labels';
import { useStemResources } from '../../stem/queries';
import { stemKeys } from '../../stem/queryKeys';
import { activeResources, exercisesText, lastSection } from '../../stem/resourceProgress';
import type { StemResource } from '../../stem/types';
import { useStartTimer } from '../../stem/useStartTimer';
import { useStudyScope } from '../../store/studyScope';
import { useUserDataStore } from '../../store/userData';
import type { ILog, IMediaDocument } from '../../types';
import { getApiErrorMessage } from '../../utils/apiError';
import { languageName, logLanguage } from '../../utils/immersionLanguages';
import { getMediaDisplayTitle, titleLang } from '../../utils/mediaTitle';
import { placeInTime } from '../../utils/logTimes';
import { mixLogs } from '../../utils/mixLogs';
import { numberText } from '../../utils/numberText';
import { plural } from '../../utils/plural';
import { sameAgain } from '../../utils/sameAgain';
import { useOpenLog } from '../../hooks/useLogStart';
import { titleStart } from '../../utils/logStart';
import SameAgainButton from '../SameAgainButton';
import ActionMenu from '../ui/ActionMenu';
import Button from '../ui/Button';
import { BTN } from '../ui/buttons';
import QueryError from '../ui/QueryError';
import HiddenMediaModal from './HiddenMediaModal';
import HomeSection from './HomeSection';
import MediaCover from './MediaCover';
import { MAX_CARDS, readCardLimit, saveCardLimit } from './cardLimit';

const COVER = 'h-26 w-18';

function toMedia(media: NonNullable<ILog['media']>, language: string): IMediaDocument {
  const known = media as Partial<IMediaDocument>;
  return {
    // The form needs the length of an episode or a movie, and the number of volumes.
    ...known,
    contentId: media.contentId,
    title: { ...media.title, contentTitleNative: media.title?.contentTitleNative ?? media.contentId },
    originalLanguage: media.originalLanguage || language,
    contentImage: media.contentImage ?? undefined,
    coverImage: known.coverImage ?? media.contentImage ?? undefined,
    type: (media.type as IMediaDocument['type']) ?? 'anime',
    isAdult: known.isAdult ?? false,
    isAdultImage: known.isAdultImage ?? false,
  };
}

function amountText({ time, episodes, pages, chars }: ILog): string | null {
  if (time) return minutesText(time);
  if (episodes) return `${episodes} ${plural(episodes, 'episode', 'episodes')}`;
  if (pages) return `${pages} ${plural(pages, 'page', 'pages')}`;
  return chars ? `${numberText(chars)} ${plural(chars, 'character', 'characters')}` : null;
}

/** The titles and resources of the newest logs, to log them again. */
export default function ContinueList() {
  const { user, setUser } = useUserDataStore();
  const username = user?.username;
  const scope = useStudyScope();
  const [hasLanguages, hasStem] = [scope !== 'stem', scope !== 'languages'];
  const queryClient = useQueryClient();
  const [limit, setLimit] = useState(readCardLimit);
  const [isManaging, setIsManaging] = useState(false);
  const openLog = useOpenLog();
  const session = useStartSession();
  const problems = useStartTimer();

  const recent = useQuery({
    queryKey: ['recentLogs', username],
    queryFn: () => getRecentLogsFn(username, MAX_CARDS),
    // Logs can arrive from the other computers through the sync, so read again after a minute.
    staleTime: 60_000,
    enabled: hasLanguages,
  });
  const resources = useStemResources(hasStem);
  const used = [...(hasLanguages ? [recent] : []), ...(hasStem ? [resources] : [])];
  const failed = used.find((query) => query.isError && !query.data);

  const reloadRecent = () => void queryClient.invalidateQueries({ queryKey: ['recentLogs', username] });
  const hide = useMutation({
    mutationFn: (mediaId: string) => hideRecentMediaFn('add', mediaId),
    onSuccess: () => {
      reloadRecent();
      void queryClient.invalidateQueries({ queryKey: ['hiddenRecentMedia'] });
    },
    onError: (error) => toast.error(getApiErrorMessage(error)),
  });

  // LogCelebrationHost shows the XP. The saved user needs the new numbers too.
  const refreshUser = async () => {
    if (!user) return;
    try {
      const fresh = await getUserFn(user.username);
      setUser({ ...user, stats: fresh.stats ?? user.stats, titles: fresh.titles ?? user.titles });
    } catch (error) {
      toast.error(getApiErrorMessage(error));
    }
  };

  const content = () => {
    if (failed) return <QueryError error={failed.error} onRetry={() => void failed.refetch()} retrying={failed.isFetching} />;
    if (used.some((query) => !query.data)) return <div className="skeleton h-32 rounded-box" />;
    // Logs of a playlist have the channel as their title, and the channel is not what the user watched.
    const logs = (hasLanguages ? (recent.data ?? []) : []).filter((log) => log.media?.contentId && !log.playlistBatchId);
    const { items } = mixLogs(
      // The server puts the logs without a known date last.
      { items: logs, dateOf: (log) => new Date(placeInTime(log)), hasMore: false },
      {
        items: hasStem ? activeResources(resources.data ?? [], limit) : [],
        dateOf: (resource) => resource.lastLogAt ?? resource.createdAt,
        hasMore: false,
      }
    );
    if (!items.length)
      return (
        <div className="surface flex flex-col items-center gap-3 px-4 py-8 text-center">
          <p className="text-base-content/70">
            {scope === 'stem' ? 'No active resources' : 'What you log appears here'}
          </p>
          {hasStem && <NewResourceButton label="Add a resource" />}
        </div>
      );
    return (
      <ul className="flex snap-x gap-3 overflow-x-auto pb-1 md:grid md:grid-cols-2 md:overflow-visible md:pb-0 xl:grid-cols-3">
        {items.slice(0, limit).map((entry) => (
          <li key={`${entry.side}:${entry.item._id}`} className="w-72 shrink-0 snap-start md:w-auto md:min-w-0">
            {entry.side === 'first' ? (
              <TitleCard
                log={entry.item}
                hasLanguages={logs.some((log) => log !== entry.item && log.mediaId === entry.item.mediaId)}
                onLog={(media, language) => openLog({ ...titleStart(media), values: { language } })}
                onStart={session.start}
                onHide={(id) => hide.mutate(id)}
                onRepeated={() => void refreshUser()}
              />
            ) : (
              <ResourceCard
                resource={entry.item}
                timerLabel={problems.label}
                onStart={() => problems.open({ resourceId: entry.item._id })}
              />
            )}
          </li>
        ))}
      </ul>
    );
  };

  return (
    <HomeSection
      title="Continue"
      action={
        hasLanguages ? (
          <Button size="sm" appearance="ghost" onClick={() => setIsManaging(true)}>
            <Settings2 className="h-4 w-4" aria-hidden="true" />
            Manage
          </Button>
        ) : (
          <Link to="/stem/resources" className="link-hover text-sm text-base-content/70">
            See all
          </Link>
        )
      }
    >
      {content()}
      <HiddenMediaModal
        open={isManaging}
        onClose={() => setIsManaging(false)}
        limit={limit}
        onLimitChange={(next) => {
          setLimit(next);
          saveCardLimit(next);
        }}
        onUnhidden={reloadRecent}
      />
      {session.dialog}
      {problems.dialog}
    </HomeSection>
  );
}

interface WorkCardProps {
  cover: ReactNode;
  title: string;
  lang?: string;
  to: string;
  kind: string;
  last: string;
  menu?: ReactNode;
  children: ReactNode;
}

function WorkCard({ cover, title, lang, to, kind, last, menu, children }: WorkCardProps) {
  return (
    <article className="surface relative flex h-full gap-3 p-3" aria-label={title}>
      {cover}
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-start gap-1">
          <h3 className="min-w-0 flex-1 truncate font-semibold" lang={lang}>
            {/* The link covers the card, so the cover opens the page too. */}
            <Link to={to} className="after:absolute after:inset-0 hover:underline">
              {title}
            </Link>
          </h3>
          {menu && <div className="relative z-10 -mt-1 -mr-1">{menu}</div>}
        </div>
        <p className="truncate text-sm text-base-content/70 tabular-nums">{kind}</p>
        <p className="truncate text-sm text-base-content/70 tabular-nums">{last}</p>
        <div className="relative z-10 mt-auto flex w-fit flex-wrap gap-1 pt-1">{children}</div>
      </div>
    </article>
  );
}

function TitleCard({
  log,
  hasLanguages,
  onLog,
  onStart,
  onHide,
  onRepeated,
}: {
  log: ILog;
  /** Another card has the same title in another language. */
  hasLanguages: boolean;
  onLog: (media: IMediaDocument, language: string) => void;
  onStart: (media: IMediaDocument, language: string) => void;
  onHide: (mediaId: string) => void;
  onRepeated: () => void;
}) {
  const { formatRelativeDate } = useDateFormatting();
  const language = logLanguage(log);
  const media = toMedia(log.media!, language);
  const title = getMediaDisplayTitle(media, log.description);
  const name = hasLanguages ? `${title} (${languageName(language)})` : title;
  const again = sameAgain(log, log.episodesDone, (log.media as Partial<IMediaDocument>).episodes);
  return (
    <WorkCard
      cover={<MediaCover type={media.type} media={media} className={COVER} />}
      title={title}
      lang={titleLang(media)}
      to={`/${encodeURIComponent(media.type)}/${encodeURIComponent(media.contentId)}`}
      kind={[MEDIA_TYPE_LABELS[media.type], hasLanguages && languageName(language)].filter(Boolean).join(', ')}
      last={[amountText(log), log.unknownDate ? 'unknown date' : formatRelativeDate(log.date)].filter(Boolean).join(', ')}
      menu={
        <ActionMenu
          label={`Options for ${title}`}
          size="xs"
          actions={[{ label: 'Hide from Continue', icon: EyeOff, onSelect: () => onHide(media.contentId) }]}
        />
      }
    >
      <Button size="sm" aria-label={`Log ${name}`} onClick={() => onLog(media, language)}>
        Log
      </Button>
      {/* The computer measures the time of its own programs. */}
      <button
        type="button"
        className="btn btn-ghost btn-sm btn-square md:hidden"
        aria-label={`Start a session for ${name}`}
        onClick={() => onStart(media, language)}
      >
        <Timer className="h-4 w-4" aria-hidden="true" />
      </button>
      {again && <SameAgainButton log={log} again={again} title={title} onChanged={onRepeated} />}
    </WorkCard>
  );
}

function ResourceCard({ resource, timerLabel, onStart }: { resource: StemResource; timerLabel: string; onStart: () => void }) {
  const { formatRelativeDate } = useDateFormatting();
  // The list has only the IDs of the sections.
  const { data: detail } = useQuery({
    queryKey: stemKeys.resource(resource._id),
    queryFn: () => getStemResourceFn(resource._id),
    enabled: Boolean(resource.lastSections?.length),
  });
  const section = detail && lastSection(detail);
  const place = [section?.name, exercisesText((section ?? resource).exercises)].filter(Boolean).join(', ');
  return (
    <WorkCard
      cover={<ResourceCover kind={resource.kind} image={resource.image} className={COVER} />}
      title={resource.title}
      to={`/stem/resources/${resource._id}`}
      kind={place || KIND_LABELS[resource.kind]}
      last={resource.lastLogAt ? formatRelativeDate(resource.lastLogAt) : 'Not started'}
    >
      <Link to={`/stem/log?resource=${resource._id}`} className={BTN.action} aria-label={`Log ${resource.title}`}>
        Log
      </Link>
      <button type="button" className={BTN.icon} aria-label={`${timerLabel}: ${resource.title}`} onClick={onStart}>
        <Timer className="h-4 w-4" aria-hidden="true" />
      </button>
    </WorkCard>
  );
}

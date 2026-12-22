import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Link, useOutletContext, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { toPng } from 'html-to-image';
import { toast } from 'react-toastify';
import { Download, Share2 } from 'lucide-react';
import { getCardImageFn, getWrappedFn } from '../api/trackerApi';
import {
  IWrappedMedia,
  IWrappedStats,
  OutletProfileContextType,
} from '../types';
import { useUserDataStore } from '../store/userData';
import { useDateFormatting } from '../hooks/useDateFormatting';
import { useFeatureFlags } from '../hooks/useFeatureFlags';
import { getMediaTypeColor } from '../constants/mediaColors';
import { downloadStatsImage, shareStatsImage } from '../native/shareStatsImage';
import { isNativeApp } from '../utils/nativeRuntime';
import Button from '../components/ui/Button';
import DropdownSelect from '../components/ui/DropdownSelect';
import { PageLoader } from '../components/ui/Spinner';
import { useStatsLanguage } from '../store/statsLanguage';
import { plural } from '../utils/plural';
import { getLocale } from '../utils/timezone';

/** Width of the exported image. The card uses container queries, so it lays out the same at any viewport. */
const EXPORT_WIDTH = 1200;
const TRANSPARENT_PIXEL =
  'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

const TYPE_LABELS: Record<string, string> = {
  anime: 'Anime',
  audio: 'Audio',
  book: 'Book',
  game: 'Video Game',
  manga: 'Manga',
  movie: 'Movie',
  other: 'Other',
  'light-novel': 'Light Novel',
  reading: 'Reading',
  'tv show': 'TV Show',
  video: 'Video',
  vn: 'Visual Novel',
};

const GENRE_CLASSES = [
  'text-primary',
  'text-secondary',
  'text-accent',
  'text-base-content',
  'text-info',
];

/**
 * Replace each image in the export copy with a same-origin object URL from the card image proxy.
 * The PNG export cannot read cross-origin images without CORS headers.
 */
async function inlineExportImages(node: HTMLElement) {
  const objectUrls: string[] = [];
  await Promise.all(
    [...node.querySelectorAll('img')].map(async (img) => {
      const source = img.getAttribute('src');
      if (!source || source.startsWith('data:') || source.startsWith('blob:'))
        return;
      try {
        const url = URL.createObjectURL(await getCardImageFn(source));
        objectUrls.push(url);
        img.src = url;
      } catch {
        img.src = TRANSPARENT_PIXEL;
      }
      await img.decode().catch(() => undefined);
    })
  );
  return () => objectUrls.forEach((url) => URL.revokeObjectURL(url));
}

function mediaTitle(media: IWrappedMedia) {
  return (
    media.title?.contentTitleNative ||
    media.title?.contentTitleEnglish ||
    media.title?.contentTitleRomaji ||
    media.mediaId
  );
}

function hours(minutes: number) {
  return minutes / 60;
}

function Panel({
  title,
  children,
  className = '',
}: {
  title?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`surface-muted flex flex-col gap-3 p-4 ${className}`}>
      {title && (
        <h3 className="text-xs font-semibold uppercase tracking-wide text-base-content/70">
          {title}
        </h3>
      )}
      {children}
    </section>
  );
}

function StatPill({
  label,
  value,
  wrap = false,
}: {
  label: ReactNode;
  value: ReactNode;
  /** Let long values, such as month lists, break onto more lines. */
  wrap?: boolean;
}) {
  return (
    <div className="surface-muted flex shrink-0 items-center justify-between gap-3 px-4 py-3">
      <span className="min-w-0 text-sm text-base-content/70">{label}</span>
      <span
        className={
          wrap
            ? 'min-w-0 text-right font-bold text-primary'
            : 'shrink-0 text-right font-bold whitespace-nowrap text-primary'
        }
      >
        {value}
      </span>
    </div>
  );
}

function Cover({
  media,
  blurAdult,
  rank,
  className = 'w-16',
}: {
  media: IWrappedMedia;
  blurAdult: boolean;
  rank?: number;
  /** Width utilities. The cover keeps a 3:4 ratio. */
  className?: string;
}) {
  const src = media.contentImage;
  const blur =
    blurAdult && (media.type === 'vn' ? media.isAdultImage : media.isAdult);
  const title = mediaTitle(media);
  return (
    <Link
      to={`/${media.type}/${media.mediaId}`}
      title={title}
      className={`relative block shrink-0 overflow-hidden rounded-box bg-base-300 aspect-[3/4] ${className}`}
    >
      {src && (
        <img
          src={src}
          alt={title}
          className={`h-full w-full object-cover ${blur ? 'blur-md' : ''}`}
        />
      )}
      {rank !== undefined && (
        <span className="badge badge-primary badge-sm absolute left-1 top-1 font-bold">
          {rank}
        </span>
      )}
    </Link>
  );
}

function TopMedia({
  title,
  items,
  blurAdult,
  empty,
}: {
  title: ReactNode;
  items: IWrappedMedia[];
  blurAdult: boolean;
  empty: ReactNode;
}) {
  const { formatNumber } = useDateFormatting();
  const [first, ...rest] = items;
  return (
    <Panel title={title}>
      {first ? (
        <>
          <div className="flex items-end gap-3">
            <Cover
              media={first}
              blurAdult={blurAdult}
              rank={1}
              className="w-24"
            />
            <div className="min-w-0 flex-1">
              <p className="line-clamp-3 font-semibold leading-tight">
                {mediaTitle(first)}
              </p>
              <p className="mt-1 text-xs text-base-content/70">
                {formatNumber(hours(first.time), { maximumFractionDigits: 1 })}h
              </p>
            </div>
          </div>
          {rest.length > 0 && (
            <div className="grid grid-cols-4 gap-2">
              {rest.map((media, index) => (
                <Cover
                  key={`${media.type}:${media.mediaId}`}
                  media={media}
                  blurAdult={blurAdult}
                  rank={index + 2}
                  className="w-full"
                />
              ))}
            </div>
          )}
        </>
      ) : (
        <p className="py-6 text-center text-sm text-base-content/70">{empty}</p>
      )}
    </Panel>
  );
}

function MonthlyChart({
  monthly,
  typeOrder,
  locale,
}: {
  monthly: IWrappedStats['monthly'];
  typeOrder: string[];
  locale: string;
}) {
  const { formatNumber } = useDateFormatting();
  const width = 600;
  const height = 160;
  const slot = width / 12;
  const barWidth = slot * 0.6;
  const max = Math.max(1, ...monthly.map((month) => month.time));
  const monthName = new Intl.DateTimeFormat(locale, {
    month: 'short',
    timeZone: 'UTC',
  });
  return (
    <div className="flex flex-col gap-2">
      <div className="flex justify-between text-xs text-base-content/70">
        <span>{formatNumber(hours(max), { maximumFractionDigits: 0 })}h</span>
      </div>
      {/* Use color attributes, not classes. The PNG export does not copy class styles into SVG shapes. */}
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-36 w-full"
        preserveAspectRatio="none"
      >
        {monthly.map((month, index) => {
          let top = height;
          return typeOrder
            .filter((type) => month.types[type])
            .map((type) => {
              const barHeight = (month.types[type] / max) * height;
              top -= barHeight;
              return (
                <rect
                  key={`${month.month}:${type}`}
                  x={index * slot + (slot - barWidth) / 2}
                  y={top}
                  width={barWidth}
                  height={barHeight}
                  fill={getMediaTypeColor(type)}
                />
              );
            });
        })}
      </svg>
      <div className="grid grid-cols-12 text-center text-xs text-base-content/70">
        {monthly.map((month) => (
          <span key={month.month}>
            {monthName.format(new Date(Date.UTC(2000, month.month - 1, 1)))}
          </span>
        ))}
      </div>
    </div>
  );
}

const CHAR_TYPES = new Set(['vn', 'game', 'light-novel', 'reading', 'book']);
const EPISODE_TYPES = new Set(['anime', 'tv show']);

/** Return the natural amount for a media type, or null when only time applies. */
function typeAmount(
  row: IWrappedStats['byType'][number]
): { key: 'chars' | 'pages' | 'episodes'; count: number } | null {
  if (row.type === 'manga') {
    if (row.pages > 0) return { key: 'pages', count: row.pages };
    return row.chars > 0 ? { key: 'chars', count: row.chars } : null;
  }
  if (CHAR_TYPES.has(row.type) && row.chars > 0) {
    return { key: 'chars', count: row.chars };
  }
  if (EPISODE_TYPES.has(row.type) && row.episodes > 0) {
    return { key: 'episodes', count: row.episodes };
  }
  return null;
}

const AMOUNT_NOUNS: Record<'chars' | 'pages' | 'episodes', [string, string]> = {
  chars: ['character', 'characters'],
  pages: ['page', 'pages'],
  episodes: ['episode', 'episodes'],
};

function TypeBreakdown({ byType }: { byType: IWrappedStats['byType'] }) {
  const { formatNumber } = useDateFormatting();
  const rows = byType.filter((row) => row.time > 0).slice(0, 6);
  const total = rows.reduce((sum, row) => sum + row.time, 0) || 1;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex h-3 w-full overflow-hidden rounded-full bg-base-300">
        {rows.map((row) => (
          <span
            key={row.type}
            style={{
              width: `${(row.time / total) * 100}%`,
              backgroundColor: getMediaTypeColor(row.type),
            }}
          />
        ))}
      </div>
      <ul className="grid gap-y-2 text-sm">
        {rows.map((row) => {
          const amount = typeAmount(row);
          return (
            <li key={row.type} className="flex items-start gap-2">
              <span
                className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: getMediaTypeColor(row.type) }}
              />
              <span className="min-w-0">
                <span className="block truncate">
                  {TYPE_LABELS[row.type] ?? row.type}
                </span>
                {amount && (
                  <span className="block text-xs text-base-content/70">
                    {`${formatNumber(amount.count)} ${plural(amount.count, ...AMOUNT_NOUNS[amount.key])}`}
                  </span>
                )}
              </span>
              <span className="ml-auto text-base-content/70">
                {row.time < 60
                  ? '<1h'
                  : `${formatNumber(hours(row.time), { maximumFractionDigits: 0 })}h`}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function GenreCloud({ genres }: { genres: IWrappedStats['genres'] }) {
  const max = Math.max(1, ...genres.map((genre) => genre.time));
  // Alternate large and small words, so the cloud does not read as a sorted list.
  const ordered = genres
    .flatMap((genre, index) => (index % 2 === 0 ? [genre] : []))
    .concat(genres.filter((_, index) => index % 2 === 1).reverse());
  return (
    <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 leading-none">
      {ordered.map((genre, index) => (
        <span
          key={genre.genre}
          className={`font-bold ${GENRE_CLASSES[index % GENRE_CLASSES.length]}`}
          style={{ fontSize: `${0.75 + (genre.time / max) * 1.25}rem` }}
        >
          {genre.genre}
        </span>
      ))}
    </div>
  );
}

function FirstLastMedia({
  label,
  media,
  blurAdult,
}: {
  label: ReactNode;
  media: IWrappedMedia | null;
  blurAdult: boolean;
}) {
  return (
    <div className="flex min-w-0 flex-1 flex-col items-center gap-2 text-center">
      <span className="text-xs text-base-content/70">{label}</span>
      {media ? (
        <>
          <Cover media={media} blurAdult={blurAdult} />
          <span className="line-clamp-2 text-xs font-medium">
            {mediaTitle(media)}
          </span>
        </>
      ) : (
        <span className="text-sm text-base-content/70">-</span>
      )}
    </div>
  );
}

function WrappedCard({
  stats,
  username,
  avatar,
  banner,
  blurAdult,
}: {
  stats: IWrappedStats;
  username: string;
  avatar?: string;
  banner?: string;
  blurAdult: boolean;
}) {
  const { formatNumber } = useDateFormatting();
  const avatarSrc = avatar;
  const bannerSrc = banner;
  const locale = getLocale();
  const number = (value: number, digits = 0) =>
    formatNumber(value, { maximumFractionDigits: digits });
  const { totals } = stats;
  const totalHours = hours(totals.time);
  const readingShare =
    totals.time > 0 ? (totals.readingTime / totals.time) * 100 : 0;
  const delta =
    stats.previousYear && stats.previousYear.time > 0
      ? Math.round(
          ((totals.time - stats.previousYear.time) / stats.previousYear.time) *
            100
        )
      : null;
  const topPercent =
    stats.percentile !== null
      ? Math.max(1, Math.ceil(100 - stats.percentile))
      : null;
  const mostActiveDay = stats.mostActiveDay
    ? new Intl.DateTimeFormat(locale, {
        month: 'short',
        day: 'numeric',
        timeZone: 'UTC',
      }).format(new Date(`${stats.mostActiveDay.date}T00:00:00Z`))
    : '-';
  const weekday =
    stats.peakWeekday !== null
      ? new Intl.DateTimeFormat(locale, {
          weekday: 'long',
          timeZone: 'UTC',
        }).format(
          // January 4, 1970 was a Sunday.
          new Date(Date.UTC(1970, 0, 4 + stats.peakWeekday))
        )
      : '-';
  const peakHour =
    stats.peakHour !== null
      ? new Intl.DateTimeFormat(locale, {
          hour: 'numeric',
          timeZone: 'UTC',
        }).format(new Date(Date.UTC(1970, 0, 1, stats.peakHour)))
      : '-';

  return (
    <article className="@container card surface overflow-hidden">
      <header className="relative">
        {bannerSrc && (
          <div className="absolute inset-0">
            <img
              src={bannerSrc}
              alt=""
              className="h-full w-full object-cover opacity-60"
            />
            {/* Fade the banner into the card so the text stays readable. */}
            <div className="absolute inset-0 bg-gradient-to-b from-base-100/10 via-base-100/50 to-base-100" />
          </div>
        )}
        <div
          className={
            bannerSrc
              ? 'relative flex flex-col gap-4 p-5 pt-16 @3xl:flex-row @3xl:items-end @3xl:justify-between @3xl:p-8 @3xl:pt-24'
              : 'relative flex flex-col gap-4 p-5 @3xl:flex-row @3xl:items-end @3xl:justify-between @3xl:p-8 @3xl:pb-0'
          }
        >
          <div className="flex items-center gap-4">
            <div className="avatar">
              <div className="w-20 rounded-full ring-2 ring-primary ring-offset-2 ring-offset-base-100 @3xl:w-24">
                {avatarSrc ? (
                  <img src={avatarSrc} alt={username} />
                ) : (
                  <div className="flex h-full w-full items-center justify-center bg-base-300 text-2xl font-bold">
                    {username.slice(0, 2).toUpperCase()}
                  </div>
                )}
              </div>
            </div>
            <div className="min-w-0">
              <h2 className="truncate text-2xl font-bold @3xl:text-4xl">
                {username}
              </h2>
              <p className="text-sm text-base-content/70">
                {`${number(totalHours)} hours of immersion in ${stats.year}`}
              </p>
            </div>
          </div>
          <div className="@3xl:text-right">
            <p className="text-xl font-bold text-primary @3xl:text-3xl">
              {`Nihongo Wrapped ${stats.year}`}
            </p>
            <p className="text-sm font-semibold text-base-content/70">
              nihongotracker.app
            </p>
          </div>
        </div>
      </header>

      <div className="grid gap-4 p-5 @3xl:grid-cols-12 @3xl:p-8">
        <div className="flex flex-col gap-2 @3xl:col-span-4 @5xl:col-span-3">
          <StatPill
            label="Level"
            value={
              stats.level.start === stats.level.end
                ? stats.level.end
                : `${stats.level.start} → ${stats.level.end}`
            }
          />
          <StatPill
            label="Days active"
            value={`${stats.daysActive}/${stats.daysInYear}`}
          />
          <StatPill
            label="Months active"
            value={`${stats.monthsActive}/12`}
          />
          <StatPill
            label="Longest streak"
            value={`${stats.longestStreak} ${plural(stats.longestStreak, 'day', 'days')}`}
          />
          <StatPill label="Most active day" value={mostActiveDay} />
          <StatPill label="Favorite weekday" value={weekday} />
          <StatPill label="Peak hour" value={peakHour} />
          <StatPill label="Logs" value={number(totals.logs)} />
          <StatPill
            label="Completed"
            value={number(stats.completed.total)}
          />
          <StatPill
            label="Achievements"
            value={number(stats.achievementsUnlocked)}
          />
        </div>

        <div className="grid gap-4 @3xl:col-span-8 @3xl:grid-cols-2 @5xl:col-span-9 @5xl:grid-cols-3">
          <Panel title="Immersion" className="@3xl:col-span-2">
            <div className="grid grid-cols-2 gap-x-4 gap-y-3 *:min-w-0">
              <div>
                <p className="truncate text-3xl font-black text-primary @5xl:text-4xl">
                  {number(totalHours)}
                </p>
                <p className="text-xs text-base-content/70">
                  Hours
                </p>
              </div>
              <div>
                <p className="truncate text-3xl font-black @5xl:text-4xl">
                  {number(totals.xp)}
                </p>
                <p className="text-xs text-base-content/70">XP</p>
              </div>
              <div>
                <p className="truncate text-2xl font-bold">
                  {number(totals.chars)}
                </p>
                <p className="text-xs text-base-content/70">
                  Characters
                </p>
              </div>
              <div>
                <p className="truncate text-2xl font-bold">
                  {number(totals.episodes)}
                </p>
                <p className="text-xs text-base-content/70">
                  Episodes
                </p>
              </div>
            </div>
            <div className="flex flex-col gap-1">
              <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-base-300">
                <span
                  className="bg-primary"
                  style={{ width: `${readingShare}%` }}
                />
                <span
                  className="bg-secondary"
                  style={{ width: `${100 - readingShare}%` }}
                />
              </div>
              <div className="flex justify-between text-xs text-base-content/70">
                <span>
                  Reading · {number(hours(totals.readingTime))}h
                </span>
                <span>
                  Listening ·{' '}
                  {number(hours(totals.listeningTime))}h
                </span>
              </div>
            </div>
          </Panel>

          <div className="grid grid-cols-2 gap-4 @3xl:col-span-2 @5xl:col-span-1 @5xl:grid-cols-1">
            <Panel title="Percentile">
              <p className="text-2xl font-black text-primary @3xl:text-3xl">
                {topPercent !== null
                  ? `Top ${topPercent}%`
                  : '-'}
              </p>
              <p className="text-xs text-base-content/70">
                By XP among active users this year
              </p>
            </Panel>
            <Panel title="Vs. last year">
              <p
                className={`text-2xl font-black @3xl:text-3xl ${delta !== null && delta < 0 ? 'text-error' : 'text-success'}`}
              >
                {delta !== null
                  ? `${delta > 0 ? '+' : ''}${delta}%`
                  : 'First year'}
              </p>
              <p className="text-xs text-base-content/70">
                Change in immersion hours
              </p>
            </Panel>
          </div>

          <TopMedia
            title="Top watched"
            items={stats.topWatched}
            blurAdult={blurAdult}
            empty="Nothing watched this year."
          />
          <TopMedia
            title="Top read"
            items={stats.topRead}
            blurAdult={blurAdult}
            empty="Nothing read this year."
          />

          <Panel title="First and last">
            <div className="flex gap-3 @3xl:flex-col @5xl:flex-row">
              <FirstLastMedia
                label="First"
                media={stats.firstMedia}
                blurAdult={blurAdult}
              />
              <FirstLastMedia
                label="Last"
                media={stats.lastMedia}
                blurAdult={blurAdult}
              />
            </div>
          </Panel>

          <Panel
            title="Monthly activity by media type"
            className="@3xl:order-1 @3xl:col-span-2 @5xl:order-none"
          >
            <MonthlyChart
              monthly={stats.monthly}
              typeOrder={stats.byType.map((row) => row.type)}
              locale={locale}
            />
          </Panel>

          <Panel title="Media types">
            <TypeBreakdown byType={stats.byType} />
          </Panel>

          {stats.genres.length > 0 && (
            <Panel
              title="Top genres"
              className="@3xl:order-2 @3xl:col-span-2 @5xl:order-none @5xl:col-span-3"
            >
              <GenreCloud genres={stats.genres} />
            </Panel>
          )}
        </div>
      </div>
    </article>
  );
}

export default function WrappedScreen() {
  const { user, username } = useOutletContext<OutletProfileContextType>();
  const loggedUser = useUserDataStore((state) => state.user);
  const [searchParams, setSearchParams] = useSearchParams();
  const yearParam = Number(searchParams.get('year')) || undefined;
  const [exporting, setExporting] = useState<'download' | 'share' | null>(null);
  const exportRef = useRef<HTMLDivElement | null>(null);

  const statsLanguage = useStatsLanguage();
  const {
    data: stats,
    isLoading,
    isError,
  } = useQuery({
    queryKey: ['wrapped', username, yearParam ?? 'current', statsLanguage],
    queryFn: () => getWrappedFn(username, yearParam, statsLanguage),
    enabled: Boolean(username),
    staleTime: 5 * 60_000,
    retry: false,
    meta: { silentError: true },
  });

  const blurAdult = loggedUser?.settings?.blurAdultContent ?? false;
  const featureFlags = useFeatureFlags();
  const isAdminPreview =
    !featureFlags.wrapped && Boolean(loggedUser?.roles?.includes('admin'));
  const fileName = useMemo(
    () => `nihongo-wrapped-${username}-${stats?.year ?? ''}.png`,
    [username, stats?.year]
  );

  useEffect(() => {
    if (!exporting) return;
    let cancelled = false;
    const mode = exporting;
    // Wait for the hidden copy to lay out and for its images to load.
    const timer = window.setTimeout(async () => {
      const node = exportRef.current;
      if (!node || cancelled) return;
      try {
        const release = await inlineExportImages(node);
        const dataUrl = await toPng(node, {
          pixelRatio: 2,
          imagePlaceholder: TRANSPARENT_PIXEL,
        }).finally(release);
        const blob = await (await fetch(dataUrl)).blob();
        if (mode === 'download') {
          downloadStatsImage(blob, fileName);
        } else {
          const result = await shareStatsImage(
            blob,
            fileName,
            `${username}'s Nihongo Wrapped ${stats?.year ?? ''}`,
            `My ${stats?.year ?? ''} in language immersion on NihongoTracker.`
          );
          if (result === 'downloaded')
            toast.info('Sharing is not available here, so the image was downloaded.');
        }
      } catch (error) {
        if (!(error instanceof Error && error.name === 'AbortError')) {
          toast.error('Could not create the image. Try again.');
        }
      } finally {
        if (!cancelled) setExporting(null);
      }
    }, 300);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [exporting, fileName, stats?.year, username]);

  if (isLoading) return <PageLoader />;
  if (isError || !stats) {
    return (
      <div className="flex justify-center px-4 py-12">
        <p className="text-base-content/70">Wrapped is not available for this profile.</p>
      </div>
    );
  }

  const card = (
    <WrappedCard
      stats={stats}
      username={username}
      avatar={user?.avatar}
      banner={user?.banner}
      blurAdult={blurAdult}
    />
  );

  return (
    <div className="flex justify-center px-4 py-4 sm:px-6 sm:py-8">
      <div className="flex w-full max-w-7xl flex-col gap-4">
        {isAdminPreview && (
          <div role="status" className="alert alert-info alert-soft">
            Only admins can see Wrapped until it is turned on in the admin panel.
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <DropdownSelect
            className="select select-sm w-32"
            value={String(stats.year)}
            onChange={(event) => setSearchParams({ year: event.target.value })}
            aria-label="Year"
          >
            {stats.availableYears.map((year) => (
              <option key={year} value={year}>
                {year}
              </option>
            ))}
          </DropdownSelect>
          {loggedUser && (
            <div className="flex gap-2">
              {!isNativeApp() && (
                <Button
                  size="sm"
                  appearance="outline"
                  onClick={() => setExporting('download')}
                  disabled={exporting !== null}
                  loading={exporting === 'download'}
                >
                  <Download className="h-4 w-4" />
                  Download
                </Button>
              )}
              <Button
                size="sm"
                variant="primary"
                onClick={() => setExporting('share')}
                disabled={exporting !== null}
                loading={exporting === 'share'}
              >
                <Share2 className="h-4 w-4" />
                Share
              </Button>
            </div>
          )}
        </div>
        {card}
      </div>
      {exporting &&
        createPortal(
          <div
            aria-hidden="true"
            className="pointer-events-none fixed left-[-10000px] top-0"
            style={{ width: EXPORT_WIDTH }}
          >
            <div ref={exportRef} className="bg-base-200 p-6">
              {card}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}

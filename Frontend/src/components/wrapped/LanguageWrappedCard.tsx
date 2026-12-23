import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { getMediaTypeColor } from '../../constants/mediaColors';
import { useDateFormatting } from '../../hooks/useDateFormatting';
import type { IWrappedMedia, IWrappedStats } from '../../types';
import { EPISODE_TYPES, getLogTypeLabel } from '../../utils/logTypes';
import { getMediaDisplayTitle } from '../../utils/mediaTitle';
import { plural } from '../../utils/plural';
import { getLocale } from '../../utils/timezone';
import { hours } from '../../utils/yearText';
import {
  BigNumber,
  LastYearPanel,
  MonthlyChart,
  Panel,
  StatPill,
  TimeBreakdown,
  WrappedFrame,
  YearPills,
  type WrappedOwner,
} from './WrappedParts';

const GENRE_CLASSES = [
  'text-primary',
  'text-secondary',
  'text-accent',
  'text-base-content',
  'text-info',
];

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
  const title = getMediaDisplayTitle(media, media.mediaId);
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
                {getMediaDisplayTitle(first, first.mediaId)}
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

const CHAR_TYPES = new Set(['vn', 'game', 'light-novel', 'reading', 'book']);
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
  if (EPISODE_TYPES.includes(row.type) && row.episodes > 0) {
    return { key: 'episodes', count: row.episodes };
  }
  return null;
}

const AMOUNT_NOUNS: Record<'chars' | 'pages' | 'episodes', [string, string]> = {
  chars: ['character', 'characters'],
  pages: ['page', 'pages'],
  episodes: ['episode', 'episodes'],
};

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
            {getMediaDisplayTitle(media, media.mediaId)}
          </span>
        </>
      ) : (
        <span className="text-sm text-base-content/70">-</span>
      )}
    </div>
  );
}

/** The year of the languages. */
export default function LanguageWrappedCard({
  stats,
  owner,
  blurAdult,
}: {
  stats: IWrappedStats;
  owner: WrappedOwner;
  blurAdult: boolean;
}) {
  const { formatNumber } = useDateFormatting();
  const number = (value: number) => formatNumber(value, { maximumFractionDigits: 0 });
  const { totals } = stats;
  const readingShare = totals.time > 0 ? (totals.readingTime / totals.time) * 100 : 0;
  const named = (format: Intl.DateTimeFormatOptions, date: number) =>
    new Intl.DateTimeFormat(getLocale(), { ...format, timeZone: 'UTC' }).format(new Date(date));
  // January 4, 1970 was a Sunday.
  const weekday = stats.peakWeekday !== null ? named({ weekday: 'long' }, Date.UTC(1970, 0, 4 + stats.peakWeekday)) : '-';
  const peakHour = stats.peakHour !== null ? named({ hour: 'numeric' }, Date.UTC(1970, 0, 1, stats.peakHour)) : '-';
  const types = stats.byType.map((row) => {
    const amount = typeAmount(row);
    return {
      key: row.type,
      label: getLogTypeLabel(row.type) ?? row.type,
      color: getMediaTypeColor(row.type),
      minutes: row.time,
      detail: amount ? `${formatNumber(amount.count)} ${plural(amount.count, ...AMOUNT_NOUNS[amount.key])}` : undefined,
    };
  });

  return (
    <WrappedFrame
      owner={owner}
      title={`Nihongo Wrapped ${stats.year}`}
      summary={`${number(hours(totals.time))} hours of immersion in ${stats.year}`}
      pills={
        <>
          <YearPills {...stats} mostActiveDay={stats.mostActiveDay?.date ?? null} />
          <StatPill label="Favorite weekday" value={weekday} />
          <StatPill label="Peak hour" value={peakHour} />
          <StatPill label="Logs" value={number(totals.logs)} />
          <StatPill label="Completed" value={number(stats.completed.total)} />
          <StatPill label="Achievements" value={number(stats.achievementsUnlocked)} />
        </>
      }
    >
      <Panel title="Immersion" className="@3xl:col-span-2">
        <div className="grid grid-cols-2 gap-x-4 gap-y-3 *:min-w-0">
          <BigNumber size="main" label="Hours" value={number(hours(totals.time))} />
          <BigNumber size="large" label="XP" value={number(totals.xp)} />
          <BigNumber size="small" label="Characters" value={number(totals.chars)} />
          <BigNumber size="small" label="Episodes" value={number(totals.episodes)} />
        </div>
        <div className="flex flex-col gap-1">
          <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-base-300">
            <span className="bg-primary" style={{ width: `${readingShare}%` }} />
            <span className="bg-secondary" style={{ width: `${100 - readingShare}%` }} />
          </div>
          <div className="flex justify-between text-xs text-base-content/70">
            <span>Reading · {number(hours(totals.readingTime))}h</span>
            <span>Listening · {number(hours(totals.listeningTime))}h</span>
          </div>
        </div>
      </Panel>
      <LastYearPanel minutes={totals.time} previous={stats.previousYear?.time ?? null} label="Change in immersion hours" />

      <TopMedia title="Top watched" items={stats.topWatched} blurAdult={blurAdult} empty="Nothing watched this year." />
      <TopMedia title="Top read" items={stats.topRead} blurAdult={blurAdult} empty="Nothing read this year." />
      <Panel title="First and last">
        <div className="flex gap-3 @3xl:flex-col @5xl:flex-row">
          <FirstLastMedia label="First" media={stats.firstMedia} blurAdult={blurAdult} />
          <FirstLastMedia label="Last" media={stats.lastMedia} blurAdult={blurAdult} />
        </div>
      </Panel>

      <Panel title="Monthly activity by media type" className="@3xl:order-1 @3xl:col-span-2 @5xl:order-none">
        <MonthlyChart months={stats.monthly.map((month) => month.types)} parts={types} />
      </Panel>
      <Panel title="Media types">
        <TimeBreakdown rows={types} />
      </Panel>
      {stats.genres.length > 0 && (
        <Panel title="Top genres" className="@3xl:order-2 @3xl:col-span-2 @5xl:order-none @5xl:col-span-3">
          <GenreCloud genres={stats.genres} />
        </Panel>
      )}
    </WrappedFrame>
  );
}

import type { ReactNode } from 'react';
import { getMediaTypeColor } from '../../constants/mediaColors';
import { useDateFormatting } from '../../hooks/useDateFormatting';
import type { IWrappedMedia, IWrappedStats } from '../../types';
import { EPISODE_TYPES, getLogTypeLabel } from '../../utils/logTypes';
import { getMediaDisplayTitle, titleLang } from '../../utils/mediaTitle';
import { plural } from '../../utils/plural';
import { getLocale } from '../../utils/timezone';
import { periodBars, periodText, periodTitle, periodUnit } from '../../utils/wrappedPeriod';
import { hours } from '../../utils/yearText';
import { Cover, TopMedia } from './TopMedia';
import {
  BigNumber,
  ActivityChart,
  ChangePanel,
  Panel,
  SplitBar,
  StatPill,
  TimeBreakdown,
  WrappedFrame,
  PeriodPills,
  type WrappedOwner,
} from './WrappedParts';

const GENRE_CLASSES = [
  'text-primary',
  'text-secondary',
  'text-accent',
  'text-base-content',
  'text-info',
];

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
          <span className="line-clamp-2 text-xs font-medium" lang={titleLang(media)}>
            {getMediaDisplayTitle(media, media.mediaId)}
          </span>
        </>
      ) : (
        <span className="text-sm text-base-content/70">-</span>
      )}
    </div>
  );
}

/** The year or the month of the languages. */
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
  const unit = periodUnit(stats);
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
      title={`Nihongo ${periodTitle(stats)}`}
      summary={`${number(hours(totals.time))} hours of immersion in ${periodText(stats)}`}
      pills={
        <>
          <PeriodPills {...stats} mostActiveDay={stats.mostActiveDay?.date ?? null} />
          <StatPill label="Favorite weekday" value={weekday} />
          <StatPill label="Peak hour" value={peakHour} />
          <StatPill label="Logs" value={number(totals.logs)} />
          <StatPill label="Completed" value={number(stats.completed.total)} />
          {stats.achievementsUnlocked !== null && <StatPill label="Achievements" value={number(stats.achievementsUnlocked)} />}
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
        <SplitBar
          left={{ label: 'Reading', minutes: totals.readingTime }}
          right={{ label: 'Listening', minutes: totals.listeningTime }}
        />
      </Panel>
      <ChangePanel unit={unit} minutes={totals.time} previous={stats.previous?.time ?? null} label="Change in immersion hours" />

      <TopMedia title="Top watched" items={stats.topWatched} blurAdult={blurAdult} empty={`Nothing watched this ${unit}.`} />
      <TopMedia title="Top read" items={stats.topRead} blurAdult={blurAdult} empty={`Nothing read this ${unit}.`} />
      <Panel title="First and last">
        <div className="flex gap-3 @3xl:flex-col @5xl:flex-row">
          <FirstLastMedia label="First" media={stats.firstMedia} blurAdult={blurAdult} />
          <FirstLastMedia label="Last" media={stats.lastMedia} blurAdult={blurAdult} />
        </div>
      </Panel>

      <Panel
        title={unit === 'year' ? 'Monthly activity by media type' : 'Daily activity by media type'}
        className="@3xl:order-1 @3xl:col-span-2 @5xl:order-none"
      >
        <ActivityChart bars={periodBars(stats, stats.monthly.map((month) => month.types), stats.daily)} parts={types} />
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

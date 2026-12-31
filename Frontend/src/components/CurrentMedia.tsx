import type { ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { getCurrentMediaFn } from '../api/trackerApi';
import { MEDIA_TYPE_LABELS } from '../constants/labels';
import { mediaTypeConfig } from '../constants/mediaTypeConfig';
import { useDateFormatting } from '../hooks/useDateFormatting';
import ResourceCover from '../stem/components/ResourceCover';
import { KIND_LABELS } from '../stem/labels';
import { useStemResources } from '../stem/queries';
import { activeResources } from '../stem/resourceProgress';
import { ICurrentMediaItem } from '../types';
import { languageName } from '../utils/immersionLanguages';
import { getMediaDisplayTitle, titleLang } from '../utils/mediaTitle';
import { numberText } from '../utils/numberText';
import MediaCover from './home/MediaCover';
import SideCard from './profile/SideCard';
import { Skeleton } from './ui/Skeleton';

const COVER = 'h-14 w-10';

const PROGRESS_UNITS: Record<NonNullable<ICurrentMediaItem['progress']>['unit'], string> = {
  episodes: 'episodes',
  chars: 'characters',
  pages: 'pages',
  minutes: 'min',
};

interface RowProps {
  cover: ReactNode;
  title: string;
  lang?: string;
  to: string;
  label: string;
  /** Shows when the pointer rests on the row. */
  hint?: string;
  progress?: { current: number; total: number; unit: string } | null;
  /** A literal class with the color of the bar. */
  bar: string;
}

function Row({ cover, title, lang, to, label, hint, progress, bar }: RowProps) {
  const percent = progress && progress.total > 0 ? Math.min(100, Math.floor((progress.current / progress.total) * 100)) : null;
  const amount = progress && `${numberText(progress.current)} of ${numberText(progress.total)} ${progress.unit}`;
  return (
    <li className="relative flex items-center gap-3" title={[amount, hint].filter(Boolean).join(', ')}>
      {cover}
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold" lang={lang}>
          {/* The link covers the row, so the cover opens the page too. */}
          <Link to={to} className="after:absolute after:inset-0 hover:underline">
            {title}
          </Link>
        </p>
        <p className="mt-0.5 flex justify-between gap-2 text-xs text-base-content/70 tabular-nums">
          <span className="truncate">{label}</span>
          {percent !== null && <span>{percent}%</span>}
        </p>
        {percent !== null && (
          <div
            role="progressbar"
            aria-label={`Progress of ${title}`}
            aria-valuetext={amount!}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
            className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-base-300"
          >
            <div className={`h-full rounded-full ${bar}`} style={{ width: `${percent}%` }} />
          </div>
        )}
      </div>
    </li>
  );
}

/** The current works of the languages and the active resources of STEM. */
export default function CurrentMedia({ username }: { username: string }) {
  const { formatRelativeDate } = useDateFormatting();
  const media = useQuery({
    queryKey: ['currentMedia', username],
    queryFn: () => getCurrentMediaFn(username),
    staleTime: 60_000,
    meta: { silentError: true },
    retry: false,
  });
  const stem = useStemResources();
  const works = media.data ?? [];
  const resources = activeResources(stem.data ?? [], 3);
  const isLoading = media.isLoading || stem.isLoading;

  if (!isLoading && !works.length && !resources.length) return null;

  return (
    <SideCard title="Current content">
      {isLoading ? (
        <Skeleton className="h-40 w-full" />
      ) : (
        <ul className="space-y-3.5">
          {works.map((item) => {
            const { type, mediaId, language, progress } = item;
            const isTwice = works.some((other) => other !== item && other.mediaId === mediaId && other.type === type);
            return (
              <Row
                key={`${type}:${mediaId}:${language}`}
                cover={<MediaCover type={type} media={item} className={COVER} />}
                title={getMediaDisplayTitle(item, mediaId)}
                lang={titleLang(item)}
                to={`/${type}/${mediaId}`}
                label={isTwice ? `${MEDIA_TYPE_LABELS[type]}, ${languageName(language)}` : MEDIA_TYPE_LABELS[type]}
                hint={`last logged ${formatRelativeDate(item.lastLogDate)}`}
                progress={progress && { ...progress, unit: PROGRESS_UNITS[progress.unit] }}
                bar={mediaTypeConfig(type).accentColor}
              />
            );
          })}
          {resources.map(({ _id: id, kind, image, title, exercises: { tried, count } }) => (
            <Row
              key={id}
              cover={<ResourceCover kind={kind} image={image} className={COVER} />}
              title={title}
              to={`/stem/resources/${id}`}
              label={KIND_LABELS[kind]}
              progress={count ? { current: tried, total: count, unit: 'exercises' } : null}
              bar="bg-accent"
            />
          ))}
        </ul>
      )}
    </SideCard>
  );
}

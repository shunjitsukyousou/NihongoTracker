import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { getCurrentMediaFn } from '../api/trackerApi';
import { ICurrentMediaItem } from '../types';
import { useDateFormatting } from '../hooks/useDateFormatting';
import ProgressBar from './ProgressBar';
import { Skeleton } from './ui/Skeleton';
import { MEDIA_TYPE_LABELS } from '../constants/labels';
import { hasAdultCover } from '../utils/adultCover';
import { languageName } from '../utils/immersionLanguages';
import { getMediaDisplayTitle, titleLang } from '../utils/mediaTitle';
import { useStudyScope } from '../store/studyScope';
import ActiveResources from '../stem/components/ActiveResources';
import { useStemResources } from '../stem/queries';
import { activeResources } from '../stem/resourceProgress';

const PROGRESS_UNITS: Record<
  NonNullable<ICurrentMediaItem['progress']>['unit'],
  string
> = {
  episodes: 'episodes',
  chars: 'characters',
  pages: 'pages',
  minutes: 'min',
};

function CurrentMediaRow({
  item,
  hasLanguages,
  blurAdult,
}: {
  item: ICurrentMediaItem;
  /** Another row has the same title in another language. */
  hasLanguages: boolean;
  blurAdult: boolean;
}) {
  const { formatNumber, formatRelativeDate } = useDateFormatting();
  const cover = item.contentImage || item.coverImage;
  const blur = blurAdult && hasAdultCover(item);
  const title = getMediaDisplayTitle(item, item.mediaId);
  const { progress } = item;

  return (
    <Link
      to={`/${item.type}/${item.mediaId}`}
      className="flex items-center gap-3 rounded-box p-2 -mx-2 hover:bg-base-200 focus-visible:bg-base-200 focus:outline-none"
    >
      <div className="w-12 shrink-0 aspect-[3/4] rounded-box overflow-hidden bg-base-300">
        {cover && (
          <img
            src={cover}
            alt=""
            loading="lazy"
            className={`w-full h-full object-cover ${blur ? 'blur-md' : ''}`}
          />
        )}
      </div>
      <div className="min-w-0 flex-1 space-y-1">
        <p className="font-medium truncate" title={title} lang={titleLang(item)}>
          {title}
        </p>
        <p className="text-xs text-base-content/70 truncate">
          {hasLanguages ? `${MEDIA_TYPE_LABELS[item.type]}, ${languageName(item.language)}` : MEDIA_TYPE_LABELS[item.type]} ·{' '}
          {`Last logged ${formatRelativeDate(item.lastLogDate)}`}
        </p>
        {progress && (
          <div className="flex items-center gap-2">
            <ProgressBar
              progress={Math.min(progress.current, progress.total)}
              maxProgress={progress.total}
            />
            <span className="text-xs text-base-content/70 whitespace-nowrap">
              {`${formatNumber(progress.current)} / ${formatNumber(progress.total)} ${PROGRESS_UNITS[progress.unit]}`}
            </span>
          </div>
        )}
      </div>
    </Link>
  );
}

/** The current works of the languages and the active resources of STEM, for the chosen kind of study. */
export default function CurrentMedia({
  username,
  blurAdult,
}: {
  username: string;
  blurAdult: boolean;
}) {
  const scope = useStudyScope();
  const showsMedia = scope !== 'stem';
  const showsStem = scope !== 'languages';
  const media = useQuery({
    queryKey: ['currentMedia', username],
    queryFn: () => getCurrentMediaFn(username),
    staleTime: 60_000,
    // Private immersion activity returns 403. The widget then stays hidden.
    meta: { silentError: true },
    retry: false,
    enabled: showsMedia,
  });
  const stem = useStemResources(showsStem);
  // A query that is off can still have data of an earlier choice.
  const works = showsMedia ? (media.data ?? []) : [];
  const resources = showsStem ? activeResources(stem.data ?? [], 3) : [];
  const isLoading = media.isLoading || stem.isLoading;

  if (!isLoading && !works.length && !resources.length) return null;

  return (
    <div className="card w-full surface">
      <div className="card-body w-full p-4 sm:p-6 gap-2">
        <h2 className="card-title mb-1">Current Content</h2>
        {isLoading ? (
          <div className="space-y-3">
            {[0, 1, 2].map((index) => (
              <Skeleton key={index} className="h-16 w-full" />
            ))}
          </div>
        ) : (
          <>
            {works.length > 0 && (
              <div className="flex flex-col gap-1">
                {works.map((item) => (
                  <CurrentMediaRow
                    key={`${item.type}:${item.mediaId}:${item.language}`}
                    item={item}
                    hasLanguages={works.some((other) => other !== item && other.mediaId === item.mediaId && other.type === item.type)}
                    blurAdult={blurAdult}
                  />
                ))}
              </div>
            )}
            {resources.length > 0 && (
              <div className="-mx-4">
                <ActiveResources resources={resources} />
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

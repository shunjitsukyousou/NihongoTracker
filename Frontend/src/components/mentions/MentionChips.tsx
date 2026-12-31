import { useQuery } from '@tanstack/react-query';
import type { MouseEvent } from 'react';
import { Link } from 'react-router-dom';
import { getMediaFn } from '../../api/trackerApi';
import { useUserDataStore } from '../../store/userData';
import type { IMediaDocument } from '../../types';
import { hasAdultCover } from '../../utils/adultCover';
import { getMediaDisplayTitle, titleLang } from '../../utils/mediaTitle';
import {
  type MentionableMediaType,
} from '../../utils/markdown';
import { MEDIA_TYPE_LABELS } from '../../constants/labels';

export type MentionVariant = 'inline' | 'card';

const MENTION_STALE_TIME = 5 * 60 * 1000;

/** Keep a click on a mention from also activating a clickable parent card. */
function stopPropagation(event: MouseEvent) {
  event.stopPropagation();
}

const INLINE_CHIP =
  'not-prose mention-chip inline-flex max-w-full items-center gap-1.5 rounded-full align-middle text-[0.9em] font-medium leading-none no-underline transition-colors';

function MediaCover({
  media,
  className,
}: {
  media?: IMediaDocument;
  className: string;
}) {
  const blurAdult = useUserDataStore(
    (state) => state.user?.settings?.blurAdultContent ?? false
  );
  if (!media?.contentImage) {
    return <span className={`${className} block bg-base-300`} />;
  }
  const isAdultImage = hasAdultCover(media);
  return (
    <img
      src={media.contentImage}
      alt=""
      loading="lazy"
      className={`${className} object-cover ${isAdultImage && blurAdult ? 'blur-sm' : ''}`}
    />
  );
}

export function MediaMention({
  mediaType,
  contentId,
  label,
  variant = 'inline',
}: {
  mediaType: MentionableMediaType;
  contentId: string;
  label?: string;
  variant?: MentionVariant;
}) {
  const { data: media, isError } = useQuery({
    queryKey: ['media', contentId, mediaType],
    queryFn: () => getMediaFn(contentId, mediaType),
    staleTime: MENTION_STALE_TIME,
    meta: { silentError: true },
    retry: false,
  });

  const title = media ? getMediaDisplayTitle(media) : label || contentId;
  const mediaPath = `/${encodeURIComponent(mediaType)}/${encodeURIComponent(contentId)}`;

  if (isError) {
    return <span className="text-base-content/70">{title}</span>;
  }

  if (variant === 'card') {
    const englishTitle = media?.title?.contentTitleEnglish;
    return (
      <Link
        to={mediaPath}
        onClick={stopPropagation}
        className="not-prose mention-chip surface my-2 flex w-full max-w-md items-center gap-3 overflow-hidden p-2 pr-4 no-underline transition-shadow hover:shadow-lg"
      >
        <MediaCover media={media} className="h-20 w-14 shrink-0 rounded-field" />
        <div className="min-w-0 space-y-1">
          <p className="line-clamp-2 font-bold leading-snug text-base-content" lang={titleLang(media)}>
            {title}
          </p>
          {englishTitle && englishTitle !== title && (
            <p className="truncate text-sm text-base-content/70">
              {englishTitle}
            </p>
          )}
          <span className="badge badge-ghost badge-sm">
            {MEDIA_TYPE_LABELS[mediaType]}
          </span>
        </div>
      </Link>
    );
  }

  return (
    <Link
      to={mediaPath}
      onClick={stopPropagation}
      title={title}
      className={`${INLINE_CHIP} bg-base-200 py-0.5 pl-0.5 pr-2 text-base-content hover:bg-base-300`}
    >
      <MediaCover media={media} className="h-5 w-3.5 shrink-0 rounded-sm" />
      <span className="max-w-[16rem] truncate" lang={titleLang(media)}>{title}</span>
    </Link>
  );
}

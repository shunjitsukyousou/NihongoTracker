import { useQuery } from '@tanstack/react-query';
import type { MouseEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { getMediaFn } from '../../api/trackerApi';
import { useUserDataStore } from '../../store/userData';
import type { IMediaDocument } from '../../types';
import { getMediaDisplayTitle } from '../../utils/mediaTitle';
import {
  MENTION_MEDIA_TYPE_LABEL_KEYS,
  type MentionableMediaType,
} from '../../utils/markdown';
import OfflineImage from '../OfflineImage';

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
  const isAdultImage =
    media.type === 'vn' ? (media.isAdultImage ?? false) : media.isAdult;
  return (
    <OfflineImage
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
  const { t } = useTranslation('common');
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
    const nativeTitle = media?.title?.contentTitleNative;
    return (
      <Link
        to={mediaPath}
        onClick={stopPropagation}
        className="not-prose mention-chip surface my-2 flex w-full max-w-md items-center gap-3 overflow-hidden p-2 pr-4 no-underline transition-shadow hover:shadow-lg"
      >
        <MediaCover media={media} className="h-20 w-14 shrink-0 rounded-field" />
        <div className="min-w-0 space-y-1">
          <p className="line-clamp-2 font-bold leading-snug text-base-content">
            {title}
          </p>
          {nativeTitle && nativeTitle !== title && (
            <p className="truncate text-sm text-base-content/70">
              {nativeTitle}
            </p>
          )}
          <span className="badge badge-ghost badge-sm">
            {t(MENTION_MEDIA_TYPE_LABEL_KEYS[mediaType])}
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
      <span className="max-w-[16rem] truncate">{title}</span>
    </Link>
  );
}

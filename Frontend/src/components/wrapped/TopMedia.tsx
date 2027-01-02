import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useDateFormatting } from '../../hooks/useDateFormatting';
import type { IWrappedMedia, TitleCard } from '../../types';
import { hasAdultCover } from '../../utils/adultCover';
import { getMediaDisplayTitle, titleLang } from '../../utils/mediaTitle';
import { hours } from '../../utils/yearText';
import { Panel } from './WrappedParts';

export function Cover({
  media,
  blurAdult,
  rank,
  className = 'w-16',
  showsTitle = false,
  isFlush = false,
}: {
  media: TitleCard;
  blurAdult: boolean;
  rank?: number;
  /** Width utilities. The cover keeps a 3:4 ratio. */
  className?: string;
  /** Show the title in place of a missing picture. */
  showsTitle?: boolean;
  /** Without corners of its own, for a cover at the edge of a card. */
  isFlush?: boolean;
}) {
  const src = media.contentImage;
  const blur = blurAdult && hasAdultCover(media);
  const title = getMediaDisplayTitle(media, media.mediaId);
  return (
    <Link
      to={`/${media.type}/${media.mediaId}`}
      title={title}
      className={`relative block shrink-0 overflow-hidden bg-base-300 aspect-[3/4] ${isFlush ? '' : 'rounded-box'} ${className}`}
    >
      {src ? (
        <img
          src={src}
          alt={title}
          className={`h-full w-full object-cover ${blur ? 'blur-md' : ''}`}
        />
      ) : (
        showsTitle && (
          <span className="flex h-full items-center justify-center p-2 text-center text-xs font-semibold" lang={titleLang(media)}>
            <span className="line-clamp-5 break-words">{title}</span>
          </span>
        )
      )}
      {rank !== undefined && (
        <span className="badge badge-primary badge-sm absolute left-1 top-1 font-bold">
          {rank}
        </span>
      )}
    </Link>
  );
}

export function TopMedia({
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
              <p className="line-clamp-3 font-semibold leading-tight" lang={titleLang(first)}>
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

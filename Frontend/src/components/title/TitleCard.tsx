import type { ReactNode } from 'react';
import { MEDIA_TYPE_LABELS } from '../../constants/labels';
import type { IRelatedTitle } from '../../types';
import { hasAdultCover } from '../../utils/adultCover';
import { getMediaDisplayTitle, titleLang } from '../../utils/mediaTitle';
import StatusBadge from './StatusBadge';
import TitleLink from './TitleLink';

/** The cover and the name of a title of AniList or VNDB, with a link to its page. */
export default function TitleCard({
  item,
  blurAdult,
  note,
  year,
}: {
  item: IRelatedTitle;
  blurAdult: boolean;
  note?: ReactNode;
  year?: number | null;
}) {
  const image = item.contentImage || item.coverImage;
  const name = getMediaDisplayTitle(item);
  const isBlurred = blurAdult && hasAdultCover(item);
  return (
    <TitleLink title={item} className="group block">
      <div className="relative aspect-2/3 overflow-hidden rounded-field bg-base-300 group-data-menu-open/title:ring-2 group-data-menu-open/title:ring-primary">
        {image && (
          <img
            src={image}
            alt=""
            loading="lazy"
            className={`size-full object-cover transition-transform group-hover:scale-105 ${isBlurred ? 'blur-md' : ''}`}
          />
        )}
        <StatusBadge title={item} />
      </div>
      <p className="mt-1 line-clamp-2 break-words text-sm font-medium group-hover:underline" title={name} lang={titleLang(item)}>
        {name}
      </p>
      {note && <p className="break-words text-xs text-base-content/70">{note}</p>}
      <p className="text-xs text-base-content/70">{[MEDIA_TYPE_LABELS[item.type], year].filter(Boolean).join(', ')}</p>
    </TitleLink>
  );
}

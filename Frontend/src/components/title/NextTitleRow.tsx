import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { NextTitle } from '../../api/upNextApi';
import { MEDIA_TYPE_LABELS } from '../../constants/labels';
import { getMediaDisplayTitle, titleLang } from '../../utils/mediaTitle';
import MediaCover from '../home/MediaCover';

/** A title that the owner can start now. */
export default function NextTitleRow({ media, note, children }: { media: NextTitle; note: string; children: ReactNode }) {
  const title = getMediaDisplayTitle(media);
  return (
    <div className="flex items-center gap-3">
      <MediaCover type={media.type} media={media} className="h-20 w-14" />
      <div className="min-w-0 flex-1">
        <p className="text-sm text-base-content/70">{note}</p>
        <Link
          to={`/${encodeURIComponent(media.type)}/${encodeURIComponent(media.contentId)}`}
          className="link-hover line-clamp-2 font-medium break-words"
          lang={titleLang(media)}
        >
          {title}
        </Link>
        <p className="text-sm text-base-content/70">{MEDIA_TYPE_LABELS[media.type]}</p>
      </div>
      {children}
    </div>
  );
}

import type { ReactNode } from 'react';
import type { IRelatedTitle } from '../../types';
import { getMediaDisplayTitle, titleLang } from '../../utils/mediaTitle';
import MediaCover from '../home/MediaCover';
import StatusBadge from './StatusBadge';
import TitleLink from './TitleLink';

interface TitleCardProps {
  item: IRelatedTitle;
  /** A short fact in the left corner of the cover, such as the difficulty. */
  badge?: string | false | null;
  /** A literal class with the color of the badge. */
  badgeClass?: string;
  /** A card with a button at the top needs the status at the bottom. */
  statusPlace?: 'top' | 'bottom';
  /** The lines below the name, in small text. */
  children?: ReactNode;
}

/** The poster of a title that can be outside the list of the owner, with a link to its page. */
export default function TitleCard({ item, badge, badgeClass = 'badge-neutral', statusPlace, children }: TitleCardProps) {
  const name = getMediaDisplayTitle(item);
  return (
    <TitleLink title={item} className="block min-w-0" tooltip={name}>
      <div className="relative aspect-2/3 overflow-hidden rounded-field bg-base-300 group-data-menu-open/title:ring-2 group-data-menu-open/title:ring-primary">
        <MediaCover type={item.type} media={item} isLarge className="size-full rounded-none! transition-transform group-hover/title:scale-105" />
        {badge && <span className={`badge badge-sm absolute top-1.5 left-1.5 ${badgeClass}`}>{badge}</span>}
        <StatusBadge title={item} place={statusPlace} />
      </div>
      <p className="mt-1 line-clamp-2 text-sm font-medium break-words group-hover/title:underline" lang={titleLang(item)}>
        {name}
      </p>
      <div className="mt-0.5 space-y-0.5 text-xs break-words text-base-content/70">{children}</div>
    </TitleLink>
  );
}

/** The place of a card that still loads. */
export function TitleCardSkeleton() {
  return (
    <div>
      <div className="skeleton aspect-2/3 w-full rounded-field" />
      <div className="skeleton mt-2 h-4 w-3/4" />
    </div>
  );
}

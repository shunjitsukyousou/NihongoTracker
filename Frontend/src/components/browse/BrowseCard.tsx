import { ImageOff, Star, Users } from 'lucide-react';
import type { IBrowseItem } from '../../api/browseApi';
import { MEDIA_TYPE_LABELS } from '../../constants/labels';
import { useUserDataStore } from '../../store/userData';
import { hasAdultCover } from '../../utils/adultCover';
import { episodesText } from '../../utils/animeFilters';
import { getMediaDisplayTitle, titleLang } from '../../utils/mediaTitle';
import { volumesText } from '../../utils/mangaFilters';
import { plural } from '../../utils/plural';
import { vnLength } from '../../utils/vnFilters';
import StatusBadge from '../title/StatusBadge';
import TitleLink from '../title/TitleLink';

export default function BrowseCard({ item }: { item: IBrowseItem }) {
  const blurAdult = useUserDataStore(
    (state) => state.user?.settings?.blurAdultContent ?? true
  );
  const image = item.contentImage || item.coverImage;
  const shouldBlur = blurAdult && hasAdultCover(item);
  const title = getMediaDisplayTitle(item);
  const meta = [
    MEDIA_TYPE_LABELS[item.type],
    item.year ? String(item.year) : null,
    vnLength(item) ?? episodesText(item) ?? volumesText(item),
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <TitleLink title={item} className="group block min-w-0" tooltip={title}>
      <div className="relative aspect-[2/3] overflow-hidden rounded-box bg-base-300 shadow-sm group-data-menu-open/title:ring-2 group-data-menu-open/title:ring-primary">
        {image ? (
          <img
            src={image}
            alt=""
            loading="lazy"
            className={`h-full w-full object-cover transition-transform duration-300 group-hover:scale-105 ${shouldBlur ? 'blur-md' : ''}`}
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center">
            <ImageOff className="h-8 w-8 text-base-content/40" />
          </div>
        )}
        {item.jitenDifficulty !== null && (
          <span className="badge badge-neutral badge-sm absolute left-2 top-2">
            {`Jiten ${item.jitenDifficulty.toFixed(1)}`}
          </span>
        )}
        <StatusBadge title={item} />
      </div>
      <p className="mt-2 line-clamp-2 text-sm font-semibold leading-snug group-hover:text-primary" lang={titleLang(item)}>
        {title}
      </p>
      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-base-content/70">
        <span>{meta}</span>
        {item.rating !== null && (
          <span className="inline-flex items-center gap-0.5">
            <Star className="h-3 w-3 fill-warning text-warning" />
            {item.rating.toFixed(1)}
          </span>
        )}
        {item.readers > 0 && (
          <span
            className="inline-flex items-center gap-0.5"
            title={`${item.readers} ${plural(item.readers, 'user', 'users')} logged this in the last year`}
          >
            <Users className="h-3 w-3" />
            {item.readers}
          </span>
        )}
      </div>
    </TitleLink>
  );
}

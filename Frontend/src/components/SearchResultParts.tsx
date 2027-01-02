import { mediaTypeConfig } from '../constants/mediaTypeConfig';
import type { SearchResultType } from '../types';
import { getMediaDisplayTitle, titleLang } from '../utils/mediaTitle';
import MediaCover from './home/MediaCover';

interface SearchResultPartsProps {
  media: SearchResultType;
  isActive?: boolean;
  showsType?: boolean;
}

/** The cover, the names, and the type of a search result. The row around them is a button. */
function SearchResultParts({ media, isActive = false, showsType = true }: SearchResultPartsProps) {
  const { label, icon: TypeIcon } = mediaTypeConfig(media.type);

  return (
    <>
      <MediaCover type={media.type} media={{ ...media, coverImage: null }} className="h-12 w-9" />

      <div className="flex-1 text-left min-w-0">
        <p className="font-semibold text-sm truncate leading-tight" lang={titleLang(media)}>
          {getMediaDisplayTitle(media)}
        </p>
        {media.title.contentTitleEnglish && media.title.contentTitleNative && (
          <p className="text-xs text-base-content/70 truncate mt-0.5">{media.title.contentTitleEnglish}</p>
        )}
      </div>

      {showsType && (
        <span className={`badge badge-sm gap-1 flex-shrink-0 ${isActive ? 'badge-primary' : 'badge-ghost'}`}>
          <TypeIcon className="w-3 h-3" />
          <span className="sr-only sm:not-sr-only">{label}</span>
        </span>
      )}
    </>
  );
}

export default SearchResultParts;

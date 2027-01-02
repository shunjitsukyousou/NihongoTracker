import { mediaTypeConfig } from '../constants/mediaTypeConfig';
import type { SearchResultType } from '../types';
import { getMediaDisplayTitle, titleLang } from '../utils/mediaTitle';

interface SearchResultPartsProps {
  media: SearchResultType;
  isBlurred: boolean;
  isActive?: boolean;
  showsType?: boolean;
}

/** The cover, the names, and the type of a search result. The row around them is a button. */
function SearchResultParts({ media, isBlurred, isActive = false, showsType = true }: SearchResultPartsProps) {
  const { label, icon: TypeIcon, color } = mediaTypeConfig(media.type);

  return (
    <>
      <div className="w-9 h-12 rounded-md overflow-hidden flex-shrink-0 ring-1 ring-base-content/10">
        {media.contentImage ? (
          <img
            src={media.contentImage}
            alt={media.title.contentTitleNative}
            className={`w-full h-full object-cover ${isBlurred ? 'blur-sm' : ''}`}
            loading="lazy"
          />
        ) : (
          <div className="flex items-center justify-center w-full h-full bg-base-300">
            <TypeIcon className={`w-4 h-4 ${color} opacity-50`} />
          </div>
        )}
      </div>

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

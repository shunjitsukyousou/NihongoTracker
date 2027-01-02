import { Link } from 'react-router-dom';
import { useUserDataStore } from '../../store/userData';
import type { IMakerPreview } from '../../types';
import { hasAdultCover } from '../../utils/adultCover';
import { makerPath, makerRoles } from '../../utils/makers';
import { getMediaDisplayTitle, textLang, titleLang } from '../../utils/mediaTitle';
import TitleLink from '../title/TitleLink';
import FavoriteMakerButton from './FavoriteMakerButton';

/** The preview of a person or a studio: the name, the roles, and a few titles. */
export default function MakerCard({ maker, note, onClose }: { maker: IMakerPreview; note?: string; onClose: () => void }) {
  const blurAdult = useUserDataStore((state) => state.user?.settings?.blurAdultContent ?? true);
  const name = maker.original ?? maker.name;
  return (
    <div className="space-y-3">
      <div>
        <p className="text-base font-semibold break-words" lang={textLang(name, maker.titles[0]?.originalLanguage)}>{name}</p>
        <p className="text-xs break-words text-base-content/70">
          {[maker.original && maker.name, makerRoles(maker)].filter(Boolean).join(' · ')}
        </p>
      </div>
      {maker.titles.length > 0 && (
        <ul className="grid grid-cols-4 gap-2" aria-label="Titles">
          {maker.titles.map((title) => {
            const image = title.contentImage || title.coverImage;
            return (
              <li key={`${title.type}:${title.contentId}`} className="min-w-0">
                <TitleLink title={title} className="block" tooltip={getMediaDisplayTitle(title)}>
                  <span className="block aspect-2/3 overflow-hidden rounded-field bg-base-300 group-data-marked/title:ring-2 group-data-marked/title:ring-primary">
                    {image && (
                      <img src={image} alt="" className={`size-full object-cover ${blurAdult && hasAdultCover(title) ? 'blur-md' : ''}`} />
                    )}
                  </span>
                  <span className="mt-1 line-clamp-2 text-xs font-medium break-words" lang={titleLang(title)}>
                    {getMediaDisplayTitle(title)}
                  </span>
                  <span className="line-clamp-2 text-xs break-words text-base-content/70">
                    {title.characters?.length ? title.characters.join(', ') : title.year}
                  </span>
                </TitleLink>
              </li>
            );
          })}
        </ul>
      )}
      {note && <p className="text-xs whitespace-pre-wrap text-base-content/80 italic">{note}</p>}
      <div className="flex items-center justify-between gap-2">
        <FavoriteMakerButton makerId={maker.makerId} />
        <Link to={makerPath(maker.makerId)} className="link-hover text-primary" onClick={onClose}>
          All titles
        </Link>
      </div>
    </div>
  );
}

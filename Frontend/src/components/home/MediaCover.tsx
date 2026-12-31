import { useState } from 'react';
import { mediaTypeConfig } from '../../constants/mediaTypeConfig';
import { useUserDataStore } from '../../store/userData';
import type { ILog } from '../../types';
import { hasAdultCover } from '../../utils/adultCover';

interface CoverMedia {
  contentImage?: string | null;
  coverImage?: string | null;
  isAdult?: boolean;
  isAdultImage?: boolean;
}

/** The cover of a title, or the icon of its type when there is no cover or it does not load. */
export default function MediaCover({ type, media, className }: { type: ILog['type']; media?: CoverMedia | null; className: string }) {
  const blurAdult = useUserDataStore((state) => state.user?.settings?.blurAdultContent ?? true);
  const [failed, setFailed] = useState<string | null>(null);
  const image = media?.contentImage || media?.coverImage;
  const { icon: Icon, bgColor, color } = mediaTypeConfig(type);
  if (!image || failed === image)
    return (
      <div className={`flex shrink-0 items-center justify-center rounded-field ${bgColor} ${className}`}>
        <Icon className={`h-5 w-5 ${color}`} aria-hidden="true" />
      </div>
    );
  const isAdult = hasAdultCover(media, type);
  return (
    <div className={`shrink-0 overflow-hidden rounded-field bg-base-300 ${className}`}>
      <img
        src={image}
        alt=""
        loading="lazy"
        className={isAdult && blurAdult ? 'h-full w-full scale-110 object-cover blur-sm' : 'h-full w-full object-cover'}
        onError={() => setFailed(image)}
      />
    </div>
  );
}

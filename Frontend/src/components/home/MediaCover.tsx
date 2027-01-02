import { useState, type CSSProperties } from 'react';
import { mediaTypeConfig } from '../../constants/mediaTypeConfig';
import { useCoverBlur } from '../../hooks/useCoverBlur';
import type { ILog } from '../../types';

interface CoverMedia {
  contentImage?: string | null;
  coverImage?: string | null;
  isAdult?: boolean;
  isAdultImage?: boolean;
}

interface MediaCoverProps {
  type: ILog['type'];
  media?: CoverMedia | null;
  /** The size. Other corners need the important form, such as `rounded-sm!`. */
  className: string;
  style?: CSSProperties;
}

/**
 * The cover of a title, or the icon of its type when there is no cover or it does not load.
 * The elements are spans, because a button or a paragraph can hold a cover.
 */
export default function MediaCover({ type, media, className, style }: MediaCoverProps) {
  const needsBlur = useCoverBlur();
  const [failed, setFailed] = useState<string | null>(null);
  const image = media?.contentImage || media?.coverImage;
  const { icon: Icon, bgColor, color } = mediaTypeConfig(type);
  if (!image || failed === image)
    return (
      <span className={`flex shrink-0 items-center justify-center rounded-field ${bgColor} ${className}`} style={style}>
        <Icon className={`h-5 max-h-3/5 w-5 max-w-3/5 ${color}`} aria-hidden="true" />
      </span>
    );
  return (
    <span className={`block shrink-0 overflow-hidden rounded-field bg-base-300 ${className}`} style={style}>
      <img
        src={image}
        alt=""
        loading="lazy"
        className={needsBlur(media, type) ? 'h-full w-full scale-110 object-cover blur-sm' : 'h-full w-full object-cover'}
        onError={() => setFailed(image)}
      />
    </span>
  );
}

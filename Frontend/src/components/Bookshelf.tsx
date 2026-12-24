import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { getAverageColorFn } from '../api/trackerApi';
import type { IMediaDocument } from '../types';
import { spineWidth } from '../utils/bookshelf';
import { textOn, toCss, type Rgb } from '../utils/coverColor';
import { mediaSelectionKey } from '../utils/immersionList';
import { limitRuns } from '../utils/limitRuns';
import { getMediaDisplayTitle, titleLang } from '../utils/mediaTitle';

// The server downloads the cover for each color, and a browser keeps few connections open.
const loadColor = limitRuns(3, async (image: string, signal: AbortSignal) =>
  signal.aborted ? null : getAverageColorFn(image)
);

/** A spine of this width has space for a second line. */
const TWO_LINES = 56;

function Spine({ media, username }: { media: IMediaDocument; username: string }) {
  const image = media.contentImage || media.coverImage;
  const { data: color } = useQuery({
    queryKey: ['averageColor', image],
    queryFn: ({ signal }) => loadColor(image!, signal),
    enabled: Boolean(image),
    staleTime: Infinity,
  });
  const cover = color?.value.slice(0, 3) as Rgb | undefined;
  const title = getMediaDisplayTitle(media);
  const width = spineWidth(media);

  return (
    <li className="bookshelf-place">
      <Link
        to={`/${media.type}/${media.contentId}/${username}`}
        title={title}
        className="flex h-full items-center justify-center overflow-hidden rounded-t-sm border-x border-black/25 bg-base-content/20 px-1 py-3 text-base-content transition-transform hover:-translate-y-1 focus-visible:-translate-y-1 motion-reduce:transition-none"
        style={{
          width,
          ...(cover && { backgroundColor: toCss(cover), color: toCss(textOn(cover)) }),
        }}
      >
        <span
          lang={titleLang(media)}
          className={`max-h-full text-sm font-semibold [writing-mode:vertical-rl] ${width < TWO_LINES ? 'line-clamp-1' : 'line-clamp-2'}`}
        >
          {title}
        </span>
      </Link>
    </li>
  );
}

/** Titles as the spines of books. A longer title has a thicker spine. */
export default function Bookshelf({ titles, username }: { titles: IMediaDocument[]; username: string }) {
  return (
    <ul className="bookshelf">
      {titles.map((media) => (
        <Spine key={mediaSelectionKey(media)} media={media} username={username} />
      ))}
    </ul>
  );
}

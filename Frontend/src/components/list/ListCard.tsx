import { Ellipsis, Plus, Star } from 'lucide-react';
import { useOpenLog } from '../../hooks/useLogStart';
import type { IMediaDocument } from '../../types';
import { titleStart } from '../../utils/logStart';
import { getMediaDisplayTitle, titleLang } from '../../utils/mediaTitle';
import MediaCover from '../home/MediaCover';
import TitleLink from '../title/TitleLink';
import type { ListSelection } from './listSelection';
import TitleMenuButton from './TitleMenuButton';
import { useListTitle } from './useListTitle';

export default function ListCard({ media, selection }: { media: IMediaDocument; selection: ListSelection }) {
  const openLog = useOpenLog();
  const { typeLabel, TypeIcon, typeColor, amount, when, statusLabel, StatusIcon, statusColor, progress } = useListTitle(media);
  const title = getMediaDisplayTitle(media);
  const isSelected = selection.isOn && selection.has(media);

  const content = (
    <>
      <div
        className={`relative aspect-[3/4] overflow-hidden rounded-box shadow-sm outline-primary group-data-menu-open/title:outline-3 group-data-menu-open/title:-outline-offset-3 ${isSelected ? 'outline-3 -outline-offset-3' : ''}`}
      >
        <MediaCover type={media.type} media={media} isLarge className="h-full w-full" />
        {progress !== null && (
          <span className="absolute inset-x-0 bottom-0 h-1.5 bg-neutral" aria-hidden="true">
            <span className="block h-full bg-primary" style={{ width: `${progress * 100}%` }} />
          </span>
        )}
      </div>
      <h3 className="mt-2 line-clamp-2 text-sm font-semibold leading-snug" lang={titleLang(media)}>
        {title}
      </h3>
      <p className="mt-1 flex items-center gap-1.5 text-xs text-base-content/70">
        <TypeIcon className={`h-3.5 w-3.5 shrink-0 ${typeColor}`} role="img" aria-label={typeLabel} />
        <span className="min-w-0 flex-1 truncate">{amount}</span>
        {media.score ? (
          <span className="flex items-center gap-0.5 font-semibold tabular-nums text-base-content" aria-label={`Your score: ${media.score}`}>
            <Star className="h-3 w-3 text-warning" aria-hidden="true" />
            {media.score}
          </span>
        ) : null}
      </p>
      {when && <p className="mt-0.5 text-xs text-base-content/70 first-letter:uppercase">{when}</p>}
    </>
  );

  // The browser skips the work for the cards outside of the window.
  const frame = 'relative min-w-0 [content-visibility:auto] [contain-intrinsic-size:auto_20rem]';
  if (selection.isOn)
    return (
      <label className={`${frame} cursor-pointer`}>
        {content}
        <input
          type="checkbox"
          className="checkbox checkbox-primary absolute left-2 top-2 bg-base-100"
          checked={isSelected}
          disabled={selection.isBusy}
          onChange={() => selection.toggle(media)}
          aria-label={`Select ${title}`}
        />
      </label>
    );

  return (
    <article className={frame}>
      <TitleLink title={media} className="block" tooltip={title}>
        {content}
      </TitleLink>
      <div className="pointer-events-none absolute inset-x-0 top-0 aspect-[3/4]">
        <TitleMenuButton
          title={media}
          label={media.type === 'video' ? 'Actions' : `Set status: ${statusLabel}`}
          className="btn btn-neutral btn-sm btn-circle pointer-events-auto max-md:w-11 absolute right-1.5 top-1.5"
        >
          {media.type === 'video' ? (
            <Ellipsis className="h-4 w-4" aria-hidden="true" />
          ) : (
            <StatusIcon className={`h-4 w-4 ${statusColor}`} aria-hidden="true" />
          )}
        </TitleMenuButton>
        <button
          type="button"
          className="btn btn-primary btn-sm btn-circle pointer-events-auto max-md:w-11 absolute bottom-3 right-1.5"
          aria-label="Log"
          title="Log"
          onClick={() => openLog(titleStart(media))}
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </article>
  );
}

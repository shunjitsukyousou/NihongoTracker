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

export default function ListRow({ media, selection }: { media: IMediaDocument; selection: ListSelection }) {
  const openLog = useOpenLog();
  const { typeLabel, TypeIcon, typeColor, amount, when, statusLabel, StatusIcon, statusColor, progress } = useListTitle(media);
  const title = getMediaDisplayTitle(media);
  const second = [media.title.contentTitleEnglish, media.title.contentTitleRomaji].find((name) => name && name !== title);

  const content = (
    <>
      <MediaCover type={media.type} media={media} className="h-12 w-9" />
      <span className="min-w-0 flex-1">
        <h3 className="truncate text-sm font-semibold" lang={titleLang(media)}>
          {title}
        </h3>
        <span className="flex items-center gap-1.5 text-xs text-base-content/70">
          <TypeIcon className={`h-3.5 w-3.5 shrink-0 ${typeColor}`} role="img" aria-label={typeLabel} />
          <span className="truncate">{second ?? typeLabel}</span>
        </span>
      </span>
      <span className="hidden w-40 shrink-0 text-xs text-base-content/70 md:block">
        {amount}
        {progress !== null && (
          <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-base-300" aria-hidden="true">
            <span className="block h-full bg-primary" style={{ width: `${progress * 100}%` }} />
          </span>
        )}
      </span>
      <span className="hidden w-28 shrink-0 text-xs text-base-content/70 first-letter:uppercase sm:block">{when}</span>
      <span className="hidden w-9 shrink-0 text-sm font-semibold tabular-nums sm:block">
        {media.score ? (
          <span className="flex items-center gap-0.5" aria-label={`Your score: ${media.score}`}>
            <Star className="h-3 w-3 text-warning" aria-hidden="true" />
            {media.score}
          </span>
        ) : null}
      </span>
    </>
  );

  if (selection.isOn)
    return (
      <li>
        <label className={`flex cursor-pointer items-center gap-3 px-3 py-2 ${selection.has(media) ? 'bg-primary/10' : 'hover:bg-base-200/60'}`}>
          <input
            type="checkbox"
            className="checkbox checkbox-primary checkbox-sm"
            checked={selection.has(media)}
            disabled={selection.isBusy}
            onChange={() => selection.toggle(media)}
            aria-label={`Select ${title}`}
          />
          {content}
        </label>
      </li>
    );

  return (
    <li className="flex items-center gap-1 pr-2 hover:bg-base-200/60">
      <TitleLink title={media} className="flex min-w-0 flex-1 items-center gap-3 py-2 pl-3 data-menu-open:bg-primary/10">
        {content}
      </TitleLink>
      <TitleMenuButton
        title={media}
        label={media.type === 'video' ? 'Actions' : `Set status: ${statusLabel}`}
        className="btn btn-ghost btn-sm btn-square max-md:w-11"
      >
        {media.type === 'video' ? (
          <Ellipsis className="h-4 w-4" aria-hidden="true" />
        ) : (
          <StatusIcon className={`h-4 w-4 ${statusColor}`} aria-hidden="true" />
        )}
      </TitleMenuButton>
      <button
        type="button"
        className="btn btn-primary btn-sm btn-square max-md:w-11"
        aria-label="Log"
        title="Log"
        onClick={() => openLog(titleStart(media))}
      >
        <Plus className="h-4 w-4" aria-hidden="true" />
      </button>
    </li>
  );
}

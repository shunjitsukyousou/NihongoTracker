import type { LibraryActions } from '../../hooks/useLibraryActions';
import type { LibraryItem } from '../../utils/library';
import { getMediaDisplayTitle, titleLang } from '../../utils/mediaTitle';
import MediaCover from '../home/MediaCover';
import ActionMenu from '../ui/ActionMenu';
import EntryButtons from './EntryButtons';
import EntryLink from './EntryLink';
import { useEntryTexts } from './useEntryTexts';

export default function LibraryRow({ entry, actions }: { entry: LibraryItem; actions: LibraryActions }) {
  const { coverType, type, where, launched } = useEntryTexts(entry);
  const title = getMediaDisplayTitle(entry.media);
  const second = [entry.media.title.contentTitleEnglish, entry.media.title.contentTitleRomaji].find((name) => name && name !== title);
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2 hover:bg-base-200/60">
      <EntryLink entry={entry} className="flex min-w-0 flex-1 basis-56 items-center gap-3 data-marked:bg-primary/10">
        <MediaCover type={coverType} media={entry.media} className="h-12 w-9" />
        <span className="min-w-0 flex-1">
          <h3 className="truncate text-sm font-semibold" lang={titleLang(entry.media)}>{title}</h3>
          <span className="flex items-center gap-1.5 text-xs text-base-content/70">
            <type.icon className={`h-3.5 w-3.5 shrink-0 ${type.color}`} role="img" aria-label={type.label} />
            <span className="truncate">{second ?? type.label}</span>
          </span>
        </span>
      </EntryLink>
      <span className="w-44 shrink-0 text-xs text-base-content/70 max-sm:flex-1">
        <span className={`block ${where.isWarning ? 'text-warning' : ''}`}>{where.text}</span>
        {launched}
      </span>
      <span className="flex shrink-0 gap-1.5">
        <EntryButtons buttons={actions.buttonsOf(entry)} className="sm:w-38" isSecondFirst />
        <ActionMenu label={`Actions for ${title}`} actions={actions.menuOf(entry)} />
      </span>
    </li>
  );
}

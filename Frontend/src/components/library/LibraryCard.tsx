import { Ellipsis } from 'lucide-react';
import type { LibraryActions } from '../../hooks/useLibraryActions';
import type { LibraryItem } from '../../utils/library';
import { getMediaDisplayTitle, titleLang } from '../../utils/mediaTitle';
import MediaCover from '../home/MediaCover';
import ActionMenu from '../ui/ActionMenu';
import EntryButtons from './EntryButtons';
import EntryLink from './EntryLink';
import { useEntryTexts } from './useEntryTexts';

export default function LibraryCard({ entry, actions }: { entry: LibraryItem; actions: LibraryActions }) {
  const { coverType, type, where, launched } = useEntryTexts(entry);
  const title = getMediaDisplayTitle(entry.media);
  return (
    <article className="relative flex min-w-0 flex-col" aria-label={title}>
      <EntryLink entry={entry} className="block">
        <div className="aspect-[3/4] overflow-hidden rounded-box shadow-sm outline-primary group-data-marked/title:outline-3 group-data-marked/title:-outline-offset-3">
          <MediaCover type={coverType} media={entry.media} isLarge className="h-full w-full" />
        </div>
        <h3 className="mt-2 line-clamp-2 text-sm font-semibold leading-snug" lang={titleLang(entry.media)}>{title}</h3>
      </EntryLink>
      <p className="mt-1 flex items-center gap-1.5 text-xs text-base-content/70">
        <type.icon className={`h-3.5 w-3.5 shrink-0 ${type.color}`} role="img" aria-label={type.label} />
        <span className={`min-w-0 truncate ${where.isWarning ? 'text-warning' : ''}`} title={where.text}>{where.text}</span>
      </p>
      {launched && <p className="mt-0.5 text-xs text-base-content/70">{launched}</p>}
      <div className="mt-auto flex gap-1.5 pt-2">
        <EntryButtons buttons={actions.buttonsOf(entry)} className="min-w-0 flex-1 px-2 max-md:px-1 max-md:[&>svg]:hidden" />
      </div>
      <ActionMenu
        label={`Actions for ${title}`}
        actions={actions.menuOf(entry)}
        trigger={{
          className: 'btn btn-neutral btn-sm btn-circle max-md:w-11 absolute right-1.5 top-1.5',
          label: `Actions for ${title}`,
          content: <Ellipsis className="h-4 w-4" aria-hidden="true" />,
        }}
      />
    </article>
  );
}

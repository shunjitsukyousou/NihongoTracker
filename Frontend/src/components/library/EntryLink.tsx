import type { ReactNode } from 'react';
import { CUSTOM_PROGRAM } from '../../api/programsApi';
import type { LibraryItem } from '../../utils/library';
import { getMediaDisplayTitle } from '../../utils/mediaTitle';
import type { CardTitle } from '../../store/titleContextMenu';
import TitleLink from '../title/TitleLink';

/** The link to the title of an entry. A name of the owner has no page. */
export default function EntryLink({ entry, className, children }: { entry: LibraryItem; className: string; children: ReactNode }) {
  if (entry.type === CUSTOM_PROGRAM) return <div className={className}>{children}</div>;
  return (
    <TitleLink title={entry.media as CardTitle} className={className} tooltip={getMediaDisplayTitle(entry.media)}>
      {children}
    </TitleLink>
  );
}

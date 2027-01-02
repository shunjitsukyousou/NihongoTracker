import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useTitleContextMenu, type CardTitle } from '../../store/titleContextMenu';

interface TitleLinkProps {
  title: CardTitle;
  className: string;
  /** Shows the full name under the pointer. */
  tooltip?: string;
  children: ReactNode;
}

/** The card of a title: a link to its page, with the menu of the title for the right mouse button. Shift and a click choose it. */
export default function TitleLink({ title, className, tooltip, children }: TitleLinkProps) {
  const { isMarked, ref, onContextMenu, onClick } = useTitleContextMenu(title);
  return (
    <Link
      ref={ref}
      to={`/${encodeURIComponent(title.type)}/${encodeURIComponent(title.contentId)}`}
      className={`group/title ${className}`}
      title={tooltip}
      data-marked={isMarked || undefined}
      onContextMenu={onContextMenu}
      onClick={onClick}
    >
      {children}
    </Link>
  );
}

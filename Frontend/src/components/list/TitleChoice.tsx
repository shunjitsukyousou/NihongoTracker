import type { ReactNode } from 'react';
import { useTitleContextMenu } from '../../store/titleContextMenu';
import type { IMediaDocument } from '../../types';
import { getMediaDisplayTitle } from '../../utils/mediaTitle';
import type { ListSelection } from './listSelection';

interface TitleChoiceProps {
  media: IMediaDocument;
  selection: ListSelection;
  /** The size and the place of the checkbox. */
  checkboxClass: string;
  className: string;
  children: ReactNode;
}

/** Takes the place of `TitleLink` while the owner selects titles, with the same menu and the same mark. */
export default function TitleChoice({ media, selection, checkboxClass, className, children }: TitleChoiceProps) {
  const { isMarked, ref, onContextMenu } = useTitleContextMenu(media);
  return (
    <label
      ref={ref}
      className={`group/title cursor-pointer ${className}`}
      data-marked={isMarked || undefined}
      onContextMenu={onContextMenu}
    >
      <input
        type="checkbox"
        className={`checkbox checkbox-primary ${checkboxClass}`}
        checked={selection.has(media)}
        disabled={selection.isBusy}
        onChange={() => selection.toggle(media)}
        aria-label={`Select ${getMediaDisplayTitle(media)}`}
      />
      {children}
    </label>
  );
}

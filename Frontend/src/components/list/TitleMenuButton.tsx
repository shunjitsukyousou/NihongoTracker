import { useRef, type ReactNode } from 'react';
import { isChosenWithOthers, useTitleContextMenuStore, useTitleContextMenu } from '../../store/titleContextMenu';
import type { IMediaDocument } from '../../types';
import { MENU_EDGE, MENU_WIDTH } from '../ui/ActionMenu';

interface TitleMenuButtonProps {
  title: IMediaDocument;
  label: string;
  className: string;
  children: ReactNode;
}

/** Opens the menu of the right mouse button, which has the statuses first. */
export default function TitleMenuButton({ title, label, className, children }: TitleMenuButtonProps) {
  const { isOpen } = useTitleContextMenu(title);
  // A press outside of the menu closes it. Without this, the press on the button opens it again.
  const wasOpen = useRef(false);
  return (
    <button
      type="button"
      className={className}
      aria-label={label}
      aria-haspopup="menu"
      aria-expanded={isOpen}
      title={label}
      onPointerDown={() => {
        wasOpen.current = isOpen;
      }}
      onClick={(event) => {
        const button = event.currentTarget;
        const { left, right, top } = button.getBoundingClientRect();
        // The menu is tall, so it opens beside the button and not below it.
        const fits = right + MENU_WIDTH + 2 * MENU_EDGE <= window.innerWidth;
        const x = fits ? right + MENU_EDGE : left - MENU_WIDTH - MENU_EDGE;
        if (!wasOpen.current)
          useTitleContextMenuStore.getState().show({ title, isForSelection: isChosenWithOthers(title), x, y: top, card: button });
        wasOpen.current = false;
      }}
    >
      {children}
    </button>
  );
}

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { queryOptions, useQuery, useQueryClient } from '@tanstack/react-query';
import { createPortal } from 'react-dom';
import { getMediaFn, getUserMediaStatsFn } from '../../api/trackerApi';
import { useListedStatus } from '../../hooks/useListedStatus';
import { useTitleActions } from '../../hooks/useTitleActions';
import { useTitleListChange } from '../../hooks/useTitleListChange';
import { useTitleContextMenuStore, type TitleMenuPlace } from '../../store/titleContextMenu';
import { useUserDataStore } from '../../store/userData';
import { mediaSelectionKey, type MediaStatus } from '../../utils/immersionList';
import { getMediaDisplayTitle } from '../../utils/mediaTitle';
import { moveInMenu } from '../../utils/menuKeys';
import RemoveFromListDialog from '../RemoveFromListDialog';
import { MENU_EDGE, MENU_WIDTH, MenuItems, type MenuAction } from '../ui/ActionMenu';
import StatusRow from './StatusRow';

function TitleContextMenu({ place, isOpen, close }: { place: TitleMenuPlace; isOpen: boolean; close: () => void }) {
  const { title, x, y, card } = place;
  const { type, contentId } = title;
  const queryClient = useQueryClient();
  const username = useUserDataStore((state) => state.user?.username);
  const [isRemoving, setIsRemoving] = useState(false);
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null);
  const menuRef = useRef<HTMLUListElement>(null);

  const query = queryOptions({
    queryKey: ['media', contentId, type, username],
    queryFn: () => getMediaFn(contentId, type, username),
    // An action that needs the title shows the error.
    meta: { silentError: true },
  });
  const { data: media } = useQuery({ ...query, enabled: isOpen });
  const status = useListedStatus(title) ?? null;
  const { setStatus, remove } = useTitleListChange(title);
  const stats = useQuery({
    queryKey: ['mediaStats', contentId, type],
    queryFn: () => getUserMediaStatsFn(contentId, type),
    enabled: isRemoving,
  });
  const { actions, dialogs } = useTitleActions({
    title,
    media,
    loadMedia: () => queryClient.ensureQueryData(query),
    onRemove: status ? () => setIsRemoving(true) : undefined,
  });

  const closeMenu = () => {
    close();
    card.focus({ preventScroll: true });
  };
  const closeQuestion = () => {
    setIsRemoving(false);
    card.focus({ preventScroll: true });
  };
  const choose = (value: MediaStatus) => {
    closeMenu();
    if (value !== status) setStatus.mutate(value);
  };
  const select = (action: MenuAction) => {
    closeMenu();
    action.onSelect();
  };

  useLayoutEffect(() => {
    if (!isOpen || !menuRef.current) return;
    const { offsetHeight, offsetWidth } = menuRef.current;
    setPosition({
      top: Math.max(MENU_EDGE, Math.min(y, window.innerHeight - offsetHeight - MENU_EDGE)),
      left: Math.max(MENU_EDGE, Math.min(x, window.innerWidth - offsetWidth - MENU_EDGE)),
    });
  }, [isOpen, x, y, actions.length]);

  useEffect(() => {
    if (!isOpen) return undefined;
    menuRef.current?.focus({ preventScroll: true });
    const closeOutside = (event: Event) => {
      if (!menuRef.current?.contains(event.target as Node)) close();
    };
    document.addEventListener('pointerdown', closeOutside);
    // A scroll event can still come from a scroll before the press, so it must not close the menu.
    window.addEventListener('wheel', closeOutside, { passive: true });
    window.addEventListener('resize', close);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
      window.removeEventListener('wheel', closeOutside);
      window.removeEventListener('resize', close);
    };
  }, [isOpen, close, x, y]);

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'Escape' || event.key === 'Tab') {
      event.preventDefault();
      closeMenu();
    }
    moveInMenu(event, menuRef.current);
  };

  return (
    <>
      {isOpen &&
        createPortal(
          <ul
            ref={menuRef}
            role="menu"
            tabIndex={-1}
            aria-label={`Actions for ${getMediaDisplayTitle(title)}`}
            className="menu surface-raised z-[1000] max-h-[calc(100dvh-1rem)] flex-nowrap overflow-y-auto p-2 outline-none"
            style={{
              position: 'fixed',
              width: MENU_WIDTH,
              top: position?.top ?? y,
              left: position?.left ?? x,
            }}
            onKeyDown={onKeyDown}
            onContextMenu={(event) => event.preventDefault()}
          >
            {type !== 'video' && (
              <li role="none" className="mb-2 border-b border-base-content/10 pb-2">
                <div className="block cursor-auto p-0 hover:bg-transparent active:bg-transparent active:text-base-content">
                  <StatusRow isMenu heading="Set status" status={status} onChoose={choose} />
                </div>
              </li>
            )}
            <MenuItems actions={actions} onSelect={select} />
          </ul>,
          document.body
        )}
      {dialogs}
      {isRemoving && (
        <RemoveFromListDialog
          takesFocus
          media={title}
          logCount={stats.data?.total.logs ?? 0}
          xp={stats.data?.total.xp ?? 0}
          isCounting={stats.isLoading}
          isRemoving={remove.isPending}
          onRemove={(deleteLogs) => remove.mutate(deleteLogs, { onSuccess: closeQuestion })}
          onClose={closeQuestion}
        />
      )}
    </>
  );
}

/** Shows the menu of the card that the owner pressed with the right mouse button. */
export default function TitleContextMenuHost() {
  const { place, isOpen, close } = useTitleContextMenuStore();
  if (!place) return null;
  return <TitleContextMenu key={mediaSelectionKey(place.title)} place={place} isOpen={isOpen} close={close} />;
}

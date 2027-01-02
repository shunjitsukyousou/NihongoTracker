import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { queryOptions, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { createPortal } from 'react-dom';
import { ListPlus, NotebookText, Scale, Trash2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { getNotebookFn } from '../../api/notesApi';
import { getMediaFn, getUserMediaStatsFn } from '../../api/trackerApi';
import { useListedStatus, useListedStatuses } from '../../hooks/useListedStatus';
import { notebookKey } from '../../hooks/useNotebook';
import { useTitleActions } from '../../hooks/useTitleActions';
import { notebookOf, useTitleBatch } from '../../hooks/useTitleBatch';
import { useTitleListChange } from '../../hooks/useTitleListChange';
import { useTitleContextMenuStore, type TitleMenuPlace } from '../../store/titleContextMenu';
import { useTitleSelection } from '../../store/titleSelection';
import { useUserDataStore } from '../../store/userData';
import { mediaSelectionKey, type MediaStatus, type StatusFilter } from '../../utils/immersionList';
import { getMediaDisplayTitle } from '../../utils/mediaTitle';
import { moveInMenu } from '../../utils/menuKeys';
import { plural } from '../../utils/plural';
import { comparePath } from '../../utils/titleKeys';
import RemoveFromListDialog from '../RemoveFromListDialog';
import { MENU_EDGE, MENU_WIDTH, MenuItems, type MenuAction } from '../ui/ActionMenu';
import StatusRow from './StatusRow';

interface MenuFrameProps {
  place: TitleMenuPlace;
  isOpen: boolean;
  label: string;
  actions: MenuAction[];
  close: () => void;
  /** Above the actions. `closeMenu` also gives the focus back to the card. */
  top: (closeMenu: () => void) => ReactNode;
}

/** The menu at the pointer, for one title and for all chosen titles. */
function MenuFrame({ place: { x, y, card }, isOpen, label, actions, close, top }: MenuFrameProps) {
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null);
  const menuRef = useRef<HTMLUListElement>(null);

  const closeMenu = () => {
    close();
    card.focus({ preventScroll: true });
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

  if (!isOpen) return null;
  return createPortal(
    <ul
      ref={menuRef}
      role="menu"
      tabIndex={-1}
      aria-label={label}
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
      {top(closeMenu)}
      <MenuItems actions={actions} onSelect={select} />
    </ul>,
    document.body
  );
}

interface StatusPartProps {
  status: StatusFilter | null;
  isForMany?: boolean;
  onChoose: (status: MediaStatus) => void;
}

function StatusPart({ status, isForMany, onChoose }: StatusPartProps) {
  return (
    <li role="none" className="mb-2 border-b border-base-content/10 pb-2">
      <div className="block cursor-auto p-0 hover:bg-transparent active:bg-transparent active:text-base-content">
        <StatusRow isMenu isForMany={isForMany} heading="Set status" status={status} onChoose={onChoose} />
      </div>
    </li>
  );
}

interface ContextMenuProps {
  place: TitleMenuPlace;
  isOpen: boolean;
  close: () => void;
}

function TitleContextMenu({ place, isOpen, close }: ContextMenuProps) {
  const { title, card } = place;
  const { type, contentId } = title;
  const queryClient = useQueryClient();
  const username = useUserDataStore((state) => state.user?.username);
  const [isRemoving, setIsRemoving] = useState(false);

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
  const closeQuestion = () => {
    setIsRemoving(false);
    card.focus({ preventScroll: true });
  };

  return (
    <>
      <MenuFrame
        place={place}
        isOpen={isOpen}
        label={`Actions for ${getMediaDisplayTitle(title)}`}
        actions={actions}
        close={close}
        top={(closeMenu) =>
          type !== 'video' && (
            <StatusPart
              status={status}
              onChoose={(value) => {
                closeMenu();
                if (value !== status) setStatus.mutate(value);
              }}
            />
          )
        }
      />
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

/** Only the actions that make sense for more than one title. The other ones need a form for each title. */
function SelectionContextMenu({ place, isOpen, close }: ContextMenuProps) {
  const navigate = useNavigate();
  const { titles: selection, isBusy } = useTitleSelection();
  const titles = [...selection.values()];
  const { batch, dialogs, askForList, askToRemove } = useTitleBatch(titles);
  const statuses = useListedStatuses();
  const notebooks = useQueries({
    queries: titles.map((title) => ({
      queryKey: notebookKey(notebookOf(title)),
      queryFn: () => getNotebookFn(notebookOf(title)),
      enabled: isOpen,
      meta: { silentError: true },
    })),
  });

  // YouTube channels have no status.
  const withStatus = titles.filter(({ type }) => type !== 'video');
  const found = new Set(withStatus.map((title) => statuses?.get(mediaSelectionKey(title)) ?? null));
  const common = found.size === 1 ? [...found][0] : null;
  const hasNotes = (isOn: boolean) => notebooks.some(({ data }) => data?.isOn === isOn);

  const actions: MenuAction[] = [
    { label: 'Add to list', icon: ListPlus, onSelect: askForList },
    { label: 'Compare', icon: Scale, onSelect: () => navigate(comparePath(titles)) },
  ];
  if (hasNotes(false))
    actions.push({ label: 'Turn on story notes', icon: NotebookText, onSelect: () => batch.mutate({ kind: 'notes', isOn: true }) });
  if (hasNotes(true))
    actions.push({ label: 'Turn off story notes', icon: NotebookText, onSelect: () => batch.mutate({ kind: 'notes', isOn: false }) });
  if (titles.some((title) => statuses?.has(mediaSelectionKey(title))))
    actions.push({ label: 'Remove from list', icon: Trash2, destructive: true, onSelect: askToRemove });

  const name = `${titles.length} ${plural(titles.length, 'title', 'titles')}`;
  return (
    <>
      <MenuFrame
        place={place}
        isOpen={isOpen}
        label={`Actions for ${name}`}
        actions={actions.map((action) => ({ ...action, disabled: isBusy }))}
        close={close}
        top={(closeMenu) => (
          <>
            <li role="none" className="menu-title px-2 pb-2 pt-1">{`${name} selected`}</li>
            {withStatus.length > 0 && (
              <StatusPart
                isForMany
                status={common}
                onChoose={(status) => {
                  closeMenu();
                  if (!isBusy) batch.mutate({ kind: 'status', status });
                }}
              />
            )}
          </>
        )}
      />
      {dialogs}
    </>
  );
}

/** Shows the menu of the card that the owner pressed with the right mouse button, or of all chosen cards. */
export default function TitleContextMenuHost() {
  const { place, isOpen, close } = useTitleContextMenuStore();
  if (!place) return null;
  if (place.isForSelection) return <SelectionContextMenu place={place} isOpen={isOpen} close={close} />;
  return <TitleContextMenu key={mediaSelectionKey(place.title)} place={place} isOpen={isOpen} close={close} />;
}

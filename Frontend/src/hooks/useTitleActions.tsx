import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  CalendarClock, Image as ImageIcon, Layers, ListPlus, MonitorPlay, NotebookText, Pencil, RefreshCw, Scale, Tag, Trash2,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import { deleteOwnTitleFn } from '../api/trackerApi';
import { useNotebook, useNotebookChange } from './useNotebook';
import { useTitleProgram } from './useTitleProgram';
import type { IMediaDocument } from '../types';
import { getApiErrorMessage } from '../utils/apiError';
import { confirmDialog } from '../utils/confirmDialog';
import { getMediaDisplayTitle } from '../utils/mediaTitle';
import { notesPath } from '../utils/notebooks';
import { isOwnTitle } from '../utils/ownTitles';
import { comparePath } from '../utils/titleKeys';
import AddToListModal from '../components/AddToListModal';
import ForecastModal from '../components/ForecastModal';
import OwnTitleModal from '../components/OwnTitleModal';
import ProgramModal from '../components/programs/ProgramModal';
import TitleCover from '../components/TitleCover';
import TitleNicknames from '../components/TitleNicknames';
import TitleUpdate from '../components/TitleUpdate';
import type { MenuAction } from '../components/ui/ActionMenu';

type Dialog = 'plan' | 'list' | 'program' | 'nicknames' | 'cover' | 'update' | 'edit';

interface TitleActionsOptions {
  title: Pick<IMediaDocument, 'type' | 'contentId' | 'title'>;
  /** A card knows only a part of its title, so the rest can come later. */
  media: IMediaDocument | undefined;
  /** Waits for `media`, because the dialogs need it. */
  loadMedia?: () => Promise<unknown>;
  onRemove?: () => void;
  onDeleted?: () => void;
}

/** The actions of a title that the owner needs only now and then, with their dialogs. */
export function useTitleActions({ title, media, loadMedia, onRemove, onDeleted }: TitleActionsOptions) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const { status, program, isPending } = useTitleProgram(title);
  const close = () => setDialog(null);
  const place = { type: title.type, mediaId: title.contentId };
  const notebook = useNotebook(place);
  const changeNotebook = useNotebookChange(place);

  const remove = useMutation({
    mutationFn: () => deleteOwnTitleFn(title.contentId),
    onSuccess: () => {
      onDeleted?.();
      queryClient.removeQueries({ queryKey: ['media', title.contentId, title.type] });
      void queryClient.invalidateQueries();
      toast.success('Title deleted');
    },
    onError: (error) => toast.error(getApiErrorMessage(error)),
  });
  const askToDelete = async () => {
    const text = `Delete "${getMediaDisplayTitle(title)}"? Its cover, status, nicknames, plan, and program link go too.`;
    if (await confirmDialog(text, { title: 'Delete title', confirmLabel: 'Delete', destructive: true })) remove.mutate();
  };

  const open = (name: Dialog) => async () => {
    try {
      await loadMedia?.();
      setDialog(name);
    } catch (error) {
      toast.error(getApiErrorMessage(error));
    }
  };
  const actions: MenuAction[] = [
    { label: 'Add to list', icon: ListPlus, onSelect: open('list') },
    { label: 'Plan a finish date', icon: CalendarClock, onSelect: open('plan') },
  ];
  if (status && !isPending && !program) actions.push({ label: 'Link program', icon: MonitorPlay, onSelect: open('program') });
  if (title.type !== 'video') {
    const path = `/series/${encodeURIComponent(title.type)}/${encodeURIComponent(title.contentId)}`;
    actions.push({ label: 'Series', icon: Layers, onSelect: () => navigate(path) });
  }
  if (notebook.data) {
    const { isOn } = notebook.data;
    const turn = () => changeNotebook.mutate({ isOn: !isOn }, { onSuccess: () => !isOn && navigate(notesPath(place)) });
    actions.push({ label: isOn ? 'Turn off story notes' : 'Turn on story notes', icon: NotebookText, onSelect: turn });
  }
  actions.push(
    { label: 'Compare', icon: Scale, onSelect: () => navigate(comparePath([title])) },
    { label: 'Nicknames', icon: Tag, onSelect: open('nicknames') },
    { label: 'Change cover', icon: ImageIcon, onSelect: open('cover') },
  );
  if (isOwnTitle(title.contentId)) {
    actions.push(
      { label: 'Edit title', icon: Pencil, onSelect: open('edit') },
      { label: 'Delete title', icon: Trash2, destructive: true, disabled: remove.isPending, onSelect: () => void askToDelete() },
    );
  } else {
    actions.push({ label: 'Update info', icon: RefreshCw, onSelect: open('update') });
  }
  if (onRemove) actions.push({ label: 'Remove from list', icon: Trash2, destructive: true, onSelect: onRemove });

  const dialogs = media && (
    <>
      <ForecastModal open={dialog === 'plan'} onClose={close} initialMedia={media} />
      <AddToListModal open={dialog === 'list'} mediaId={media.contentId} mediaType={media.type} onClose={close} />
      {status && (
        <ProgramModal
          open={dialog === 'program'}
          onClose={close}
          media={media}
          program={program}
          canPick={status.canPick}
          tracking={status.tracking}
        />
      )}
      {dialog === 'nicknames' && <TitleNicknames media={media} onClose={close} />}
      {dialog === 'cover' && <TitleCover media={media} onClose={close} />}
      {dialog === 'update' && <TitleUpdate media={media} onClose={close} />}
      {dialog === 'edit' && <OwnTitleModal media={media} onClose={close} />}
    </>
  );

  return { actions, dialogs };
}

import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  CalendarClock, Ellipsis, Image as ImageIcon, Layers, ListPlus, MonitorPlay, NotebookText, Pencil, RefreshCw, Scale, Tag, Trash2,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import { deleteOwnTitleFn } from '../../api/trackerApi';
import { useNotebook, useNotebookChange } from '../../hooks/useNotebook';
import { useTitleProgram } from '../../hooks/useTitleProgram';
import type { IMediaDocument } from '../../types';
import { getApiErrorMessage } from '../../utils/apiError';
import { confirmDialog } from '../../utils/confirmDialog';
import { getMediaDisplayTitle } from '../../utils/mediaTitle';
import { notesPath } from '../../utils/notebooks';
import { isOwnTitle } from '../../utils/ownTitles';
import { comparePath } from '../../utils/titleKeys';
import AddToListModal from '../AddToListModal';
import ForecastModal from '../ForecastModal';
import OwnTitleModal from '../OwnTitleModal';
import ProgramModal from '../programs/ProgramModal';
import TitleCover from '../TitleCover';
import TitleNicknames from '../TitleNicknames';
import TitleUpdate from '../TitleUpdate';
import ActionMenu, { type MenuAction } from '../ui/ActionMenu';
import { buttonClass } from '../ui/buttons';

type Dialog = 'plan' | 'list' | 'program' | 'nicknames' | 'cover' | 'update' | 'edit';

/** The actions of a title that the owner needs only now and then. `onRemove` is only for a title without a status. */
export default function TitleMenu({ media, onRemove }: { media: IMediaDocument; onRemove?: () => void }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const { status, program, isPending } = useTitleProgram(media);
  const close = () => setDialog(null);
  const place = { type: media.type, mediaId: media.contentId };
  const notebook = useNotebook(place);
  const changeNotebook = useNotebookChange(place);

  const remove = useMutation({
    mutationFn: () => deleteOwnTitleFn(media.contentId),
    onSuccess: () => {
      navigate('/', { replace: true });
      queryClient.removeQueries({ queryKey: ['media', media.contentId, media.type] });
      void queryClient.invalidateQueries();
      toast.success('Title deleted');
    },
    onError: (error) => toast.error(getApiErrorMessage(error)),
  });
  const askToDelete = async () => {
    const text = `Delete "${getMediaDisplayTitle(media)}"? Its cover, status, nicknames, plan, and program link go too.`;
    if (await confirmDialog(text, { title: 'Delete title', confirmLabel: 'Delete', destructive: true })) remove.mutate();
  };

  const open = (name: Dialog) => () => setDialog(name);
  const actions: MenuAction[] = [
    { label: 'Add to list', icon: ListPlus, onSelect: open('list') },
    { label: 'Plan a finish date', icon: CalendarClock, onSelect: open('plan') },
  ];
  if (status && !isPending && !program) actions.push({ label: 'Link program', icon: MonitorPlay, onSelect: open('program') });
  if (media.type !== 'video') {
    const path = `/series/${encodeURIComponent(media.type)}/${encodeURIComponent(media.contentId)}`;
    actions.push({ label: 'Series', icon: Layers, onSelect: () => navigate(path) });
  }
  if (notebook.data) {
    const { isOn } = notebook.data;
    const turn = () => changeNotebook.mutate({ isOn: !isOn }, { onSuccess: () => !isOn && navigate(notesPath(place)) });
    actions.push({ label: isOn ? 'Turn off story notes' : 'Turn on story notes', icon: NotebookText, onSelect: turn });
  }
  actions.push(
    { label: 'Compare', icon: Scale, onSelect: () => navigate(comparePath([media])) },
    { label: 'Nicknames', icon: Tag, onSelect: open('nicknames') },
    { label: 'Change cover', icon: ImageIcon, onSelect: open('cover') },
  );
  if (isOwnTitle(media.contentId)) {
    actions.push(
      { label: 'Edit title', icon: Pencil, onSelect: open('edit') },
      { label: 'Delete title', icon: Trash2, destructive: true, disabled: remove.isPending, onSelect: () => void askToDelete() },
    );
  } else {
    actions.push({ label: 'Update info', icon: RefreshCw, onSelect: open('update') });
  }
  if (onRemove) actions.push({ label: 'Remove from list', icon: Trash2, destructive: true, onSelect: onRemove });

  return (
    <>
      <ActionMenu
        label="More actions"
        actions={actions}
        trigger={{
          className: buttonClass({ appearance: 'outline', shape: 'square' }),
          label: 'More actions',
          content: <Ellipsis className="size-4" />,
        }}
      />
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
}

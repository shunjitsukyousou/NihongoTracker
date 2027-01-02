import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { History } from 'lucide-react';
import { toast } from 'react-toastify';
import { copyGameSavesFn, getGameSavesFn, restoreGameSavesFn, type ISaveCopy } from '../../api/gameSavesApi';
import type { IProgram } from '../../api/programsApi';
import { useDateFormatting } from '../../hooks/useDateFormatting';
import { getApiErrorMessage } from '../../utils/apiError';
import { confirmDialog } from '../../utils/confirmDialog';
import { sizeText } from '../../utils/gamesOnDisk';
import { titleLang } from '../../utils/mediaTitle';
import { plural } from '../../utils/plural';
import Button from '../ui/Button';
import Modal from '../ui/Modal';
import QueryError from '../ui/QueryError';
import Spinner from '../ui/Spinner';

const placesOf = (saves?: { folder: string | null; chosen: string[] }) =>
  saves ? [...(saves.folder ? [saves.folder] : []), ...saves.chosen] : [];

/** The copies of the saves of a game. */
export default function GameSavesModal({ program, onClose }: { program: IProgram; onClose: () => void }) {
  const queryClient = useQueryClient();
  const { formatDateTime } = useDateFormatting();
  const queryKey = ['programs', 'saves', program._id];
  const saves = useQuery({ queryKey, queryFn: () => getGameSavesFn(program.type, program.mediaId), staleTime: 0 });
  const refresh = () => queryClient.invalidateQueries({ queryKey });

  const copy = useMutation({
    mutationFn: () => copyGameSavesFn(program.type, program.mediaId),
    onSuccess: ({ made }) => {
      void refresh();
      if (made) toast.success('Saves copied');
      else toast.info('Nothing changed since the newest copy');
    },
    onError: (error) => toast.error(getApiErrorMessage(error)),
  });
  const restore = useMutation({
    mutationFn: (item: ISaveCopy) => restoreGameSavesFn(program.type, program.mediaId, item.name),
    onSuccess: () => toast.success('Saves restored'),
    onError: (error) => toast.error(getApiErrorMessage(error)),
    onSettled: refresh,
  });
  const places = placesOf(saves.data);
  const isBusy = copy.isPending || restore.isPending;

  const confirmRestore = async (item: ISaveCopy) => {
    const confirmed = await confirmDialog(
      `The files of this copy replace the saves of now. The app copies those first. Files that are not in the copy stay.`,
      { title: `Restore the saves of ${formatDateTime(item.at)}?`, confirmLabel: 'Restore' },
    );
    if (confirmed) restore.mutate(item);
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={<>Saves of <span lang={titleLang(program.media)}>{program.media.title.contentTitleNative}</span></>}
      actions={
        <>
          <Button appearance="ghost" onClick={onClose}>Close</Button>
          <Button variant="primary" loading={copy.isPending} disabled={restore.isPending} onClick={() => copy.mutate()}>
            Copy now
          </Button>
        </>
      }
    >
      {saves.isPending ? (
        <div className="flex justify-center py-6"><Spinner /></div>
      ) : saves.isError ? (
        <QueryError error={saves.error} onRetry={() => void saves.refetch()} />
      ) : (
        <div className="space-y-4">
          <ul className="max-h-32 overflow-y-auto font-mono text-xs wrap-anywhere text-base-content/70">
            {places.map((place) => <li key={place}>{place}</li>)}
          </ul>
          {saves.data.problem && <p role="alert" className="alert alert-error alert-soft text-sm">{saves.data.problem}</p>}
          {saves.data.copies.length === 0 ? (
            <p className="text-sm text-base-content/70">No copies yet. The app makes one when the game closes.</p>
          ) : (
            <ul className="space-y-2">
              {saves.data.copies.map((item) => (
                <li key={item.name} className="surface-muted flex items-center gap-3 p-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">{formatDateTime(item.at)}</p>
                    <p className="text-xs text-base-content/70">{`${item.files} ${plural(item.files, 'file', 'files')}, ${sizeText(item.bytes)}`}</p>
                    {placesOf(item).filter((place) => !places.includes(place)).map((place) => (
                      <p key={place} className="text-xs wrap-anywhere text-warning">{`From ${place}`}</p>
                    ))}
                  </div>
                  <Button
                    size="sm"
                    disabled={isBusy}
                    loading={restore.isPending && restore.variables.name === item.name}
                    aria-label={`Restore ${formatDateTime(item.at)}`}
                    onClick={() => void confirmRestore(item)}
                  >
                    <History className="size-4" />
                    Restore
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </Modal>
  );
}

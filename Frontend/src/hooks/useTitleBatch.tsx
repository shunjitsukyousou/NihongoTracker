import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AxiosError } from 'axios';
import { toast } from 'react-toastify';
import { addMediaListEntryFn, createMediaListFn, getMediaListFn, getMyMediaListsFn } from '../api/listsApi';
import { changeNotebookFn } from '../api/notesApi';
import { removeMediaFromImmersionListFn, setMediaStatusFn } from '../api/trackerApi';
import Button from '../components/ui/Button';
import Field from '../components/ui/Field';
import Modal from '../components/ui/Modal';
import Spinner from '../components/ui/Spinner';
import { useListedStatuses } from './useListedStatus';
import { useTitleSelection, type CardTitle } from '../store/titleSelection';
import { useUserDataStore } from '../store/userData';
import { mediaSelectionKey, runMediaBatch, type MediaStatus } from '../utils/immersionList';
import { invalidateProgressQueries } from '../utils/logQueryInvalidation';
import { plural } from '../utils/plural';

type BatchAction =
  | { kind: 'status'; status: MediaStatus }
  | { kind: 'list'; listId: string }
  | { kind: 'create'; title: string }
  | { kind: 'notes'; isOn: boolean }
  | { kind: 'remove' };

export const notebookOf = ({ type, contentId }: CardTitle) => ({ type, mediaId: contentId });

/**
 * The changes of all chosen titles at once, with their dialogs. A title that changed leaves the choice,
 * and a title that failed stays for another try.
 */
export function useTitleBatch(titles: CardTitle[]) {
  const queryClient = useQueryClient();
  const [modal, setModal] = useState<'list' | 'remove' | null>(null);
  const [title, setTitle] = useState('');
  const statuses = useListedStatuses();
  const listed = titles.filter((media) => statuses?.has(mediaSelectionKey(media)));
  const lists = useQuery({
    queryKey: ['myMediaLists'],
    queryFn: () => getMyMediaListsFn(),
    enabled: modal === 'list',
  });

  const batch = useMutation({
    mutationFn: async (action: BatchAction) => {
      const items = action.kind === 'remove' ? listed : [...titles];
      const ownerId = useUserDataStore.getState().user?._id;
      if (!ownerId) throw new Error('The batch requires an authenticated owner');
      const applyToSelected = (update: (media: CardTitle) => Promise<unknown>) =>
        runMediaBatch(items, (media) => {
          if (useUserDataStore.getState().user?._id !== ownerId) {
            throw new Error('The account changed during the batch');
          }
          return update(media);
        });
      if (action.kind === 'create') {
        await createMediaListFn({
          title: action.title,
          entries: items.map((media) => ({
            mediaId: media.contentId,
            mediaType: media.type,
          })),
        });
        return {
          succeeded: items.map(mediaSelectionKey),
          failed: [],
          firstError: undefined,
        };
      }
      if (action.kind === 'list') {
        const { list } = await getMediaListFn(action.listId);
        const existing = new Set(
          (list.entries ?? []).map((entry) => `${entry.mediaType}:${entry.mediaId}`),
        );
        return applyToSelected((media) =>
          existing.has(mediaSelectionKey(media))
            ? Promise.resolve()
            : addMediaListEntryFn(action.listId, {
                mediaId: media.contentId,
                mediaType: media.type,
              }),
        );
      }
      if (action.kind === 'notes') return applyToSelected((media) => changeNotebookFn(notebookOf(media), { isOn: action.isOn }));
      return applyToSelected((media) =>
        action.kind === 'status'
          ? // YouTube channels have no status
            media.type === 'video'
            ? Promise.resolve()
            : setMediaStatusFn({
                mediaId: media.contentId,
                type: media.type,
                status: action.status,
              })
          : removeMediaFromImmersionListFn({
              mediaId: media.contentId,
              type: media.type,
              deleteLogs: false,
            }),
      );
    },
    onMutate: () => useTitleSelection.getState().setBusy(true),
    onSuccess: (result, action) => {
      useTitleSelection.getState().remove(result.succeeded);
      if (action.kind === 'status' || action.kind === 'remove') {
        for (const key of ['ImmersionList', 'currentMedia', 'immersionForecasts', 'media', 'mediaStats'])
          void queryClient.invalidateQueries({ queryKey: [key] });
        invalidateProgressQueries(queryClient);
      }
      if (action.kind === 'notes') void queryClient.invalidateQueries({ queryKey: ['notes'] });
      if (action.kind === 'list' || action.kind === 'create') {
        void queryClient.invalidateQueries({ queryKey: ['myMediaLists'] });
        void queryClient.invalidateQueries({ queryKey: ['mediaLists'] });
        void queryClient.invalidateQueries({ queryKey: ['userMediaLists'] });
        void queryClient.invalidateQueries({ queryKey: ['mediaList'] });
      }
      if (result.failed.length) {
        toast.error(
          `Updated ${result.succeeded.length} items. ${result.failed.length} failed and remain selected for retry.`,
        );
        if (
          result.firstError instanceof AxiosError &&
          result.firstError.response?.data?.message
        ) {
          toast.error(result.firstError.response.data.message);
        }
      } else {
        toast.success(
          `Updated ${result.succeeded.length} ${plural(result.succeeded.length, 'item', 'items')}.`,
        );
        setModal(null);
        setTitle('');
      }
    },
    onError: (error) =>
      toast.error(
        error instanceof AxiosError
          ? (error.response?.data?.message ?? 'Could not update the selected items. Please try again.')
          : 'Could not update the selected items. Please try again.',
      ),
    onSettled: () => useTitleSelection.getState().setBusy(false),
  });
  const disabled = batch.isPending || titles.length === 0;

  const dialogs = (
    <>
      <Modal
        open={modal === 'list'}
        title={`Add ${titles.length} ${plural(titles.length, 'item', 'items')} to a list`}
        onClose={() => setModal(null)}
        dismissable={!batch.isPending}
      >
        {lists.isLoading ? (
          <div className="flex justify-center py-6">
            <Spinner />
          </div>
        ) : lists.isError ? (
          <div className="space-y-3">
            <p className="text-error" role="alert">
              Could not load your lists.
            </p>
            <Button size="sm" onClick={() => void lists.refetch()}>
              Retry
            </Button>
          </div>
        ) : (
          <div className="flex flex-col gap-2 max-h-72 overflow-y-auto">
            {lists.data?.lists.length === 0 && (
              <p className="text-sm text-base-content/70">
                You have no lists yet. Create one below.
              </p>
            )}
            {lists.data?.lists.map((list) => (
              <Button
                key={list._id}
                appearance="ghost"
                className="justify-start"
                disabled={disabled}
                loading={
                  batch.isPending &&
                  batch.variables?.kind === 'list' &&
                  batch.variables.listId === list._id
                }
                onClick={() => batch.mutate({ kind: 'list', listId: list._id })}
              >
                <span className="truncate">{list.title}</span>
              </Button>
            ))}
          </div>
        )}
        <form
          className="mt-4 space-y-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (title.trim() && !disabled)
              batch.mutate({ kind: 'create', title: title.trim() });
          }}
        >
          <Field label="New list title">
            {(id) => (
              <input
                id={id}
                className="input focus:input-primary w-full"
                value={title}
                maxLength={100}
                disabled={batch.isPending}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="New list title"
              />
            )}
          </Field>
          <Button
            type="submit"
            variant="primary"
            size="sm"
            disabled={disabled || !title.trim()}
            loading={batch.isPending && batch.variables?.kind === 'create'}
          >
            Create list with selected items
          </Button>
        </form>
      </Modal>
      <Modal
        open={modal === 'remove'}
        title={`Remove ${listed.length} selected ${plural(listed.length, 'item', 'items')}?`}
        onClose={() => setModal(null)}
        dismissable={!batch.isPending}
        actions={
          <>
            <Button
              appearance="ghost"
              disabled={batch.isPending}
              onClick={() => setModal(null)}
            >
              Cancel
            </Button>
            <Button
              variant="error"
              disabled={disabled}
              loading={batch.isPending}
              onClick={() => batch.mutate({ kind: 'remove' })}
            >
              Remove
            </Button>
          </>
        }
      >
        <p>The selected items will be hidden from your Immersion List. Your logs and XP will be kept.</p>
      </Modal>
    </>
  );

  return {
    batch,
    isDisabled: disabled,
    dialogs,
    askForList: () => setModal('list'),
    askToRemove: () => setModal('remove'),
  };
}

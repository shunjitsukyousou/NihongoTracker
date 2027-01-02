import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AxiosError } from 'axios';
import { toast } from 'react-toastify';
import { ListPlus, Trash2 } from 'lucide-react';
import {
  addMediaListEntryFn,
  createMediaListFn,
  getMediaListFn,
  getMyMediaListsFn,
} from '../api/listsApi';
import {
  removeMediaFromImmersionListFn,
  setMediaStatusFn,
} from '../api/trackerApi';
import type { IMediaDocument } from '../types';
import { useUserDataStore } from '../store/userData';
import {
  mediaSelectionKey,
  runMediaBatch,
  type MediaStatus,
} from '../utils/immersionList';
import Button from './ui/Button';
import Field from './ui/Field';
import CompareLink from './title/CompareLink';
import StatusRow from './title/StatusRow';
import Modal from './ui/Modal';
import Spinner from './ui/Spinner';
import { plural } from '../utils/plural';
import { invalidateProgressQueries } from '../utils/logQueryInvalidation';

type BatchAction =
  | { kind: 'status'; status: MediaStatus }
  | { kind: 'list'; listId: string }
  | { kind: 'create'; title: string }
  | { kind: 'remove' };

interface BatchActionsProps {
  username: string;
  selectedMedia: IMediaDocument[];
  hiddenCount: number;
  onSelectShown: () => void;
  onDone: () => void;
  onComplete: (keys: string[]) => void;
  onBusyChange: (busy: boolean) => void;
}

export default function ImmersionListBatchActions({
  username,
  selectedMedia,
  hiddenCount,
  onSelectShown,
  onDone,
  onComplete,
  onBusyChange,
}: BatchActionsProps) {
  const queryClient = useQueryClient();
  const [modal, setModal] = useState<'list' | 'remove' | null>(null);
  const [title, setTitle] = useState('');
  const lists = useQuery({
    queryKey: ['myMediaLists'],
    queryFn: () => getMyMediaListsFn(),
    enabled: modal === 'list',
  });

  const batch = useMutation({
    mutationFn: async (action: BatchAction) => {
      const items = [...selectedMedia];
      const ownerId = useUserDataStore.getState().user?._id;
      if (!ownerId) throw new Error('The batch requires an authenticated owner');
      const applyToSelected = (update: (media: IMediaDocument) => Promise<unknown>) =>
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
    onMutate: () => onBusyChange(true),
    onSuccess: (result, action) => {
      onComplete(result.succeeded);
      void queryClient.invalidateQueries({ queryKey: ['ImmersionList'] });
      void queryClient.invalidateQueries({
        queryKey: ['recentLogs', username],
      });
      invalidateProgressQueries(queryClient);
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
    onSettled: () => onBusyChange(false),
  });
  const disabled = batch.isPending || selectedMedia.length === 0;

  return (
    <>
      <div
        role="region"
        aria-label="Selected titles"
        className="surface-raised sticky bottom-[calc(5rem+env(safe-area-inset-bottom))] z-20 flex flex-wrap items-center gap-3 p-3 md:bottom-4"
      >
        <p className="text-sm font-semibold" aria-live="polite">
          {`${selectedMedia.length} selected`}
          {hiddenCount > 0 && (
            <span className="ml-2 font-normal text-base-content/70">{`${hiddenCount} hidden by filters`}</span>
          )}
        </p>
        <div className="w-56">
          <StatusRow
            isForMany
            heading="Set status"
            status={null}
            isBusy={batch.isPending}
            onChoose={(status) => selectedMedia.length > 0 && batch.mutate({ kind: 'status', status })}
          />
        </div>
        <Button appearance="outline" size="sm" disabled={batch.isPending} onClick={onSelectShown}>
          Select all shown
        </Button>
        <Button appearance="outline" size="sm" disabled={disabled} onClick={() => setModal('list')}>
          <ListPlus className="w-4 h-4" />
          Add to list
        </Button>
        <CompareLink titles={selectedMedia} />
        <Button variant="error" appearance="outline" size="sm" disabled={disabled} onClick={() => setModal('remove')}>
          <Trash2 className="w-4 h-4" />
          Remove
        </Button>
        <Button variant="primary" size="sm" className="ml-auto" disabled={batch.isPending} onClick={onDone}>
          Done
        </Button>
      </div>
      <Modal
        open={modal === 'list'}
        title={`Add ${selectedMedia.length} ${plural(selectedMedia.length, 'item', 'items')} to a list`}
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
        title={`Remove ${selectedMedia.length} selected ${plural(selectedMedia.length, 'item', 'items')}?`}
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
}

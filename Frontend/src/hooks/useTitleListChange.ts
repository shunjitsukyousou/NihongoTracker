import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { removeMediaFromImmersionListFn, updateMediaCompletionStatusFn } from '../api/trackerApi';
import { MEDIA_STATUS_LABELS } from '../constants/labels';
import type { IMediaDocument } from '../types';
import { getApiErrorMessage } from '../utils/apiError';
import type { MediaStatus } from '../utils/immersionList';
import { invalidateChangedLogs, invalidateProgressQueries } from '../utils/logQueryInvalidation';
import { plural } from '../utils/plural';

/** Sets the status of a title, or takes the title off the list, from a page that shows more than one title. */
export function useTitleListChange({ type, contentId }: Pick<IMediaDocument, 'type' | 'contentId'>) {
  const queryClient = useQueryClient();
  const refreshTitle = () => {
    for (const queryKey of [['ImmersionList'], ['currentMedia'], ['immersionForecasts'], ['media', contentId, type]])
      void queryClient.invalidateQueries({ queryKey });
  };

  const setStatus = useMutation({
    mutationFn: (status: MediaStatus) => updateMediaCompletionStatusFn({ type, mediaId: contentId, status, source: 'manual' }),
    onSuccess: ({ status }) => {
      refreshTitle();
      invalidateProgressQueries(queryClient);
      if (status) toast.success(`Marked as ${MEDIA_STATUS_LABELS[status].toLowerCase()}.`);
    },
    onError: (error) => toast.error(getApiErrorMessage(error, "The status couldn't be updated.")),
  });

  const remove = useMutation({
    mutationFn: (deleteLogs: boolean) => removeMediaFromImmersionListFn({ type, mediaId: contentId, deleteLogs }),
    onSuccess: ({ deletedLogs }) => {
      refreshTitle();
      void queryClient.invalidateQueries({ queryKey: ['mediaStats'] });
      invalidateChangedLogs(queryClient);
      toast.success(
        deletedLogs > 0
          ? `Removed from your list (${deletedLogs} ${plural(deletedLogs, 'log', 'logs')} deleted).`
          : 'Removed from your list. Your logs were kept.'
      );
    },
    onError: (error) => toast.error(getApiErrorMessage(error, "The media couldn't be removed from your list.")),
  });

  return { setStatus, remove };
}

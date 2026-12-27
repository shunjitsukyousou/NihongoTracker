import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import { updateMediaCompletionStatusFn } from '../api/trackerApi';
import type { NextTitle } from '../api/upNextApi';
import { getApiErrorMessage } from '../utils/apiError';

/** Sets a title to "In progress" and opens its page. */
export function useStartTitle(onStarted?: () => void) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  return useMutation({
    mutationFn: ({ type, contentId }: NextTitle) =>
      updateMediaCompletionStatusFn({ type, mediaId: contentId, status: 'in_progress', source: 'manual' }),
    onSuccess: (_, { type, contentId }) => {
      for (const key of ['ImmersionList', 'media', 'currentMedia']) void queryClient.invalidateQueries({ queryKey: [key] });
      onStarted?.();
      void navigate(`/${encodeURIComponent(type)}/${encodeURIComponent(contentId)}`);
    },
    onError: (error) => toast.error(getApiErrorMessage(error)),
  });
}

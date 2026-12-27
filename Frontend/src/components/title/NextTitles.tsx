import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { updateMediaCompletionStatusFn } from '../../api/trackerApi';
import type { NextTitle } from '../../api/upNextApi';
import { useStartTitle } from '../../hooks/useStartTitle';
import { getApiErrorMessage } from '../../utils/apiError';
import { getMediaDisplayTitle } from '../../utils/mediaTitle';
import type { NextChoice } from '../../utils/nextTitles';
import Button from '../ui/Button';
import NextTitleRow from './NextTitleRow';

/** The titles that the owner can start after a finished one. */
export default function NextTitles({ choices, onStarted }: { choices: NextChoice[]; onStarted?: () => void }) {
  const queryClient = useQueryClient();
  const start = useStartTitle(onStarted);
  const plan = useMutation({
    mutationFn: ({ type, contentId }: NextTitle) =>
      updateMediaCompletionStatusFn({ type, mediaId: contentId, status: 'planning', source: 'manual' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['ImmersionList'] }),
    onError: (error) => toast.error(getApiErrorMessage(error)),
  });
  const isBusy = start.isPending || plan.isPending;
  return (
    <ul className="space-y-3">
      {choices.map(({ media, note, action }) => (
        <li key={`${media.type}:${media.contentId}`}>
          <NextTitleRow media={media} note={note}>
            {action && (
              <Button
                size="sm"
                disabled={isBusy}
                aria-label={`${action === 'start' ? 'Start' : 'Plan'} ${getMediaDisplayTitle(media)}`}
                onClick={() => (action === 'start' ? start : plan).mutate(media)}
              >
                {action === 'start' ? 'Start' : 'Plan'}
              </Button>
            )}
          </NextTitleRow>
        </li>
      ))}
    </ul>
  );
}

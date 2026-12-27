import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { setScoreFn } from '../api/trackerApi';
import type { IMediaDocument } from '../types';
import { getApiErrorMessage } from '../utils/apiError';
import DropdownSelect from './ui/DropdownSelect';

const SCORES = [10, 9, 8, 7, 6, 5, 4, 3, 2, 1];

/** The score of the owner for a title. */
export default function TitleScore({ media }: { media: IMediaDocument }) {
  const queryClient = useQueryClient();
  const { contentId, type } = media;
  const save = useMutation({
    mutationFn: (score: number | null) => setScoreFn(type, contentId, score),
    onSuccess: ({ score }) => {
      queryClient.setQueriesData<IMediaDocument>({ queryKey: ['media', contentId, type] }, (before) => before && { ...before, score });
      void queryClient.invalidateQueries({ queryKey: ['ImmersionList'] });
    },
    onError: (error) => toast.error(getApiErrorMessage(error)),
  });
  // A title gets a status with its first log.
  if (!media.mediaStatus && !media.score) return null;
  return (
    <DropdownSelect
      className="w-full"
      aria-label="Your score"
      value={media.score ?? ''}
      disabled={save.isPending}
      onChange={(event) => save.mutate(event.target.value ? Number(event.target.value) : null)}
    >
      <option value="">No score</option>
      {SCORES.map((score) => (
        <option key={score} value={score}>{`Your score: ${score}`}</option>
      ))}
    </DropdownSelect>
  );
}

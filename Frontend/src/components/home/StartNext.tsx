import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { X } from 'lucide-react';
import { toast } from 'react-toastify';
import { getUpNextFn, skipUpNextFn, UP_NEXT_KEY } from '../../api/upNextApi';
import { useNextTitles } from '../../hooks/useNextTitles';
import { getApiErrorMessage } from '../../utils/apiError';
import { getMediaDisplayTitle, titleLang } from '../../utils/mediaTitle';
import NextTitles from '../title/NextTitles';
import Button from '../ui/Button';

/** The sequel and the first planned title, after the owner finished a title. */
export default function StartNext() {
  const queryClient = useQueryClient();
  const { data } = useQuery({ queryKey: UP_NEXT_KEY, queryFn: getUpNextFn, meta: { silentError: true } });
  const choices = useNextTitles(data?.finished);
  const skip = useMutation({
    mutationFn: skipUpNextFn,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: UP_NEXT_KEY }),
    onError: (error) => toast.error(getApiErrorMessage(error)),
  });
  // A title that the owner can only wait for gives Home nothing to start.
  if (!data?.finished || !choices.some(({ action }) => action === 'start')) return null;
  const { finished } = data;
  return (
    <section className="surface space-y-3 px-4 py-3" aria-label="Start next">
      <div className="flex items-start justify-between gap-2">
        <h2 className="min-w-0 font-semibold break-words">
          You finished <span lang={titleLang(finished)}>{getMediaDisplayTitle(finished)}</span>
        </h2>
        <Button appearance="ghost" size="xs" shape="square" aria-label="Not now" title="Not now" disabled={skip.isPending} onClick={() => skip.mutate()}>
          <X className="h-4 w-4" />
        </Button>
      </div>
      <NextTitles choices={choices} />
    </section>
  );
}

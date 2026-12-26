import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Play } from 'lucide-react';
import { toast } from 'react-toastify';
import { endBreakFn } from '../../api/breaksApi';
import { BREAKS_KEY } from '../../hooks/useBreaks';
import useNow from '../../hooks/useNow';
import { formatSessionTime } from '../../hooks/useSessionElapsed';
import { resumeAfterBreak } from '../../store/sessionTimer';
import { getApiErrorMessage } from '../../utils/apiError';
import Button from '../ui/Button';

/** The break that runs now, in the small window. */
export default function BreakPanel({ since }: { since: string }) {
  const queryClient = useQueryClient();
  const now = useNow(true, since);
  const end = useMutation({
    mutationFn: endBreakFn,
    onSuccess: (answer) => {
      queryClient.setQueryData(BREAKS_KEY, answer);
      resumeAfterBreak(Date.parse(since));
    },
    onError: (error) => toast.error(getApiErrorMessage(error)),
  });
  return (
    <section className="flex flex-1 flex-col gap-2" aria-label="Break">
      <h1 className="text-sm font-medium">Break</h1>
      <p className="flex flex-1 items-center font-mono text-4xl leading-none font-bold tabular-nums">
        {formatSessionTime(Math.max(0, Math.floor((now - Date.parse(since)) / 1000)))}
      </p>
      <Button variant="primary" size="sm" loading={end.isPending} onClick={() => end.mutate()}>
        <Play className="h-4 w-4" />
        Continue
      </Button>
    </section>
  );
}

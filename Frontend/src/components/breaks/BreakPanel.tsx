import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Play } from 'lucide-react';
import { toast } from 'react-toastify';
import { endBreakFn } from '../../api/breaksApi';
import { BREAKS_KEY } from '../../hooks/useBreaks';
import useNow from '../../hooks/useNow';
import { useSmallWindowSize } from '../../hooks/useSmallWindowSize';
import { resumeAfterBreak } from '../../store/sessionTimer';
import { getApiErrorMessage } from '../../utils/apiError';
import { BarLayout } from '../smallWindow/SmallBar';
import Button from '../ui/Button';

/** The break that runs now, in the small window. */
export default function BreakPanel({ since }: { since: string }) {
  const queryClient = useQueryClient();
  const now = useNow(true, since);
  useSmallWindowSize('bar');
  const end = useMutation({
    mutationFn: endBreakFn,
    onSuccess: (answer) => {
      queryClient.setQueryData(BREAKS_KEY, answer);
      resumeAfterBreak(Date.parse(since));
    },
    onError: (error) => toast.error(getApiErrorMessage(error)),
  });
  return (
    <BarLayout label="Break" title="Break" seconds={Math.max(0, Math.floor((now - Date.parse(since)) / 1000))} running>
      <Button variant="primary" size="xs" loading={end.isPending} onClick={() => end.mutate()}>
        <Play className="h-4 w-4" />
        Continue
      </Button>
    </BarLayout>
  );
}

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Coffee } from 'lucide-react';
import { toast } from 'react-toastify';
import { startBreakFn, type IBreaks } from '../../api/breaksApi';
import { BREAKS_KEY } from '../../hooks/useBreaks';
import { getApiErrorMessage } from '../../utils/apiError';
import Button from '../ui/Button';

/** Offers a break in the small window, also when the message did not appear. */
export default function BreakOffer({ breaks }: { breaks: IBreaks }) {
  const queryClient = useQueryClient();
  const start = useMutation({
    mutationFn: startBreakFn,
    onSuccess: (answer) => queryClient.setQueryData(BREAKS_KEY, answer),
    onError: (error) => toast.error(getApiErrorMessage(error)),
  });
  return (
    <div className="flex items-center justify-between gap-2 text-xs">
      <span className="truncate font-medium">{Math.floor(breaks.studiedSeconds / 60)} min without a break</span>
      <Button size="xs" loading={start.isPending} onClick={() => start.mutate()}>
        <Coffee className="h-3.5 w-3.5" />
        Start break
      </Button>
    </div>
  );
}

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import type { OddLog } from '../../api/logCheckApi';
import { updateLogFn } from '../../api/trackerApi';
import { useUserDataStore } from '../../store/userData';
import { getApiErrorMessage } from '../../utils/apiError';
import { oddText } from '../../utils/oddLog';
import LogCard from '../LogCard';
import InfiniteScrollSentinel from '../ui/InfiniteScrollSentinel';

function OddLogRow({ log }: { log: OddLog }) {
  const queryClient = useQueryClient();
  const username = useUserDataStore((state) => state.user?.username);
  const accept = useMutation({
    mutationFn: () => updateLogFn(log._id, { checked: [...(log.checked ?? []), 'odd'] }),
    // The button stays busy until the list is new, so nobody presses it twice.
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['logs'] }),
    onError: (error) => toast.error(getApiErrorMessage(error)),
  });
  return (
    <LogCard
      log={log}
      user={username}
      odd={{
        reason: log.reasons.map(oddText).join(', '),
        onAccept: () => accept.mutate(),
        isAccepting: accept.isPending,
      }}
    />
  );
}

interface OddLogsProps {
  logs: OddLog[];
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  onLoadMore: () => void;
}

export default function OddLogs({ logs, ...more }: OddLogsProps) {
  if (!logs.length && !more.hasNextPage)
    return <p className="surface-muted p-6 text-center text-base-content/70">No odd logs.</p>;
  return (
    <div className="space-y-4">
      {logs.map((log) => (
        <OddLogRow key={log._id} log={log} />
      ))}
      <InfiniteScrollSentinel {...more} />
    </div>
  );
}

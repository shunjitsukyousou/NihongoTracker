import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { forgetCrashFn, type IBreaks } from '../api/breaksApi';
import { BREAKS_KEY, useBreaks } from '../hooks/useBreaks';
import { useDateFormatting } from '../hooks/useDateFormatting';
import useNow from '../hooks/useNow';
import { minutesText } from '../stem/labels';
import { countCrashTime, useSessionTimerStore } from '../store/sessionTimer';
import { readCrash } from '../utils/crash';
import { getApiErrorMessage } from '../utils/apiError';
import { crashPause, type Crash } from '../utils/sessionTimer';
import Button from './ui/Button';
import Modal from './ui/Modal';

/** Asks about the time after a crash that stopped the app while a timer ran. */
export default function CrashedTimerModal() {
  const breaks = useBreaks({ enabled: false, every: 0 });
  const state = useSessionTimerStore((store) => store.state);
  const crash = breaks?.crash ? readCrash(breaks.crash) : null;
  const pausedAt = crash && crashPause(state, crash);
  return crash && pausedAt !== null ? <Question crash={crash} pausedAt={pausedAt} /> : null;
}

function Question({ crash, pausedAt }: { crash: Crash; pausedAt: number }) {
  const queryClient = useQueryClient();
  const { formatTime } = useDateFormatting();
  const now = useNow(true, pausedAt);
  const minutes = Math.max(1, Math.round((now - pausedAt) / 60_000));

  const { mutate: answer, isPending } = useMutation<IBreaks, Error, boolean>({
    mutationFn: forgetCrashFn,
    // The timer continues only after the server forgot the crash. Otherwise `BreakSync` pauses it again.
    onSuccess: (state, counts) => {
      queryClient.setQueryData(BREAKS_KEY, state);
      if (counts) countCrashTime(crash);
    },
    onError: (error) => toast.error(getApiErrorMessage(error)),
  });
  return (
    <Modal
      open
      onClose={() => answer(false)}
      title="The app stopped while your timer ran"
      size="sm"
      actions={
        <>
          <Button appearance="ghost" disabled={isPending} onClick={() => answer(true)}>
            Count it
          </Button>
          <Button variant="primary" disabled={isPending} onClick={() => answer(false)}>
            Leave it out
          </Button>
        </>
      }
    >
      <p>
        The timer is paused at {formatTime(new Date(pausedAt))}. Count the {minutesText(minutes)} since then too?
      </p>
    </Modal>
  );
}

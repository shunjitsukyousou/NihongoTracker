import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { reportTimerFn } from '../../api/breaksApi';
import { BREAKS_KEY, useBreaks } from '../../hooks/useBreaks';
import { useProgramStatus } from '../../hooks/useProgramStatus';
import { pauseForBreak, useSessionTimerStore } from '../../store/sessionTimer';
import { isTimerRunning } from '../../utils/sessionTimer';

/** Tells the server if the timer runs, and pauses the timer when a break starts. */
export default function BreakSync() {
  const queryClient = useQueryClient();
  const onComputer = useProgramStatus() !== null;
  const { state, ready } = useSessionTimerStore();
  const running = isTimerRunning(state);
  const breaks = useBreaks({ enabled: running, every: 5000 });
  const restingSince = breaks?.restingSince;

  useEffect(() => {
    if (!onComputer || !ready) return;
    // Without an answer, the study time only misses this timer.
    void reportTimerFn(running)
      .then((answer) => queryClient.setQueryData(BREAKS_KEY, answer))
      .catch(() => undefined);
  }, [onComputer, ready, running, queryClient]);

  useEffect(() => {
    if (running && restingSince) pauseForBreak(Date.parse(restingSince));
  }, [running, restingSince]);

  return null;
}

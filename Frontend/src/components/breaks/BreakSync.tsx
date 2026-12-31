import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { reportTimerFn } from '../../api/breaksApi';
import { BREAKS_KEY, useBreaks } from '../../hooks/useBreaks';
import { useProgramStatus } from '../../hooks/useProgramStatus';
import { pauseRunForBreak, useQuizStore } from '../../quiz/store';
import { pauseForBreak, pauseForCrash, useSessionTimerStore } from '../../store/sessionTimer';
import { isTimerRunning } from '../../utils/sessionTimer';
import { readCrash } from '../../utils/crash';

/**
 * Tells the server if the timer or a quiz runs, and pauses both when a break starts. After a crash, it
 * pauses the timer where the app stopped.
 */
export default function BreakSync() {
  const queryClient = useQueryClient();
  const onComputer = useProgramStatus() !== null;
  const { state, ready } = useSessionTimerStore();
  const quizRuns = useQuizStore(({ run }) => run !== null && run.since !== null);
  const running = isTimerRunning(state) || quizRuns;
  const breaks = useBreaks({ enabled: running, every: 5000 });
  const restingSince = breaks?.restingSince;
  const crash = breaks?.crash;

  useEffect(() => {
    if (!onComputer || !ready) return;
    // Without an answer, the study time only misses this timer.
    void reportTimerFn(running)
      .then((answer) => queryClient.setQueryData(BREAKS_KEY, answer))
      .catch(() => undefined);
  }, [onComputer, ready, running, queryClient]);

  useEffect(() => {
    if (!running || !restingSince) return;
    const at = Date.parse(restingSince);
    pauseForBreak(at);
    pauseRunForBreak(at);
  }, [running, restingSince]);

  useEffect(() => {
    if (ready && crash) pauseForCrash(readCrash(crash));
  }, [ready, crash]);

  return null;
}

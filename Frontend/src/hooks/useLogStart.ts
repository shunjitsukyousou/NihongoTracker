import { useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import { updateAnkiDeckFn } from '../api/ankiApi';
import { discardPlaySessionFn } from '../api/programsApi';
import { markQuizTimeFn, quizKeys } from '../api/quizApi';
import { stopSessionTimer, useSessionTimerStore } from '../store/sessionTimer';
import { getApiErrorMessage } from '../utils/apiError';
import { logStartState, type LogStart, type MeasuredBy } from '../utils/logStart';
import { isProblemTimer } from '../utils/sessionTimer';

/** Opens the log page with a title or a measured time. */
export function useOpenLog() {
  const navigate = useNavigate();
  return useCallback(
    (start: LogStart, options?: { replace?: boolean }) =>
      navigate('/log', { ...options, state: logStartState(start) }),
    [navigate]
  );
}

/** Goes back to the page that opened the log page. */
export function useLeaveLog() {
  const navigate = useNavigate();
  return (start: LogStart, isSaved: boolean) => {
    // The page of the timer has nothing to show after the save.
    if (window.history.state?.idx > 0 && !(isSaved && start.measuredBy?.kind === 'timer')) navigate(-1);
    else navigate('/', { replace: true });
  };
}

/** Takes the time of a saved log off the list of its source, so nobody logs it again. */
export function useTakeMeasuredTime() {
  const queryClient = useQueryClient();
  return async (source: MeasuredBy) => {
    if (source.kind === 'program') {
      await discardPlaySessionFn(source.sessionId).catch(() => undefined);
      await queryClient.invalidateQueries({ queryKey: ['programs', 'sessions'] });
    } else if (source.kind === 'anki') {
      if (source.until)
        await updateAnkiDeckFn(source.deckId, { loggedUntil: source.until }).catch((error) =>
          toast.error(getApiErrorMessage(error))
        );
      // Anki answers slowly while it is busy.
      void queryClient.invalidateQueries({ queryKey: ['anki'] });
    } else if (source.kind === 'quiz') {
      await markQuizTimeFn(source.reports).catch((error) => toast.error(getApiErrorMessage(error)));
      void queryClient.invalidateQueries({ queryKey: quizKeys.results });
    } else {
      const { state } = useSessionTimerStore.getState();
      if (state && !isProblemTimer(state) && state.startedAt === source.startedAt) stopSessionTimer();
    }
  };
}

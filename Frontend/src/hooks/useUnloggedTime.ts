import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { getAnkiOverviewFn } from '../api/ankiApi';
import { getPlaySessionsFn } from '../api/programsApi';
import { getQuizTimeFn, quizKeys } from '../api/quizApi';
import { useStudyScope } from '../store/studyScope';
import { isLanguageChannel } from '../utils/quizChannel';
import { LOG_SESSION } from '../utils/smallWindow';
import { hasReviewTime } from '../utils/timeToLog';
import { useProgramStatus } from './useProgramStatus';

/** Anki answers slowly while it is busy, so each visit of Home does not ask it again. */
const ANKI_STALE_TIME = 2 * 60_000;

/** The time of the quizzes that no log has yet. */
export const useQuizTime = () =>
  useQuery({ queryKey: quizKeys.time, queryFn: getQuizTimeFn, meta: { silentError: true } }).data ?? [];

/**
 * The measured time without a log, for the choice between Languages and STEM: the play time of the
 * programs, the reviews of Anki, and the quizzes.
 */
export function useUnloggedTime() {
  const scope = useStudyScope();
  const [params] = useSearchParams();
  // The small window opens Home with one play session, also when Home shows only STEM.
  const hasLanguages = scope !== 'stem' || params.has(LOG_SESSION);
  const status = useProgramStatus();
  const { data: sessions = [] } = useQuery({
    queryKey: ['programs', 'sessions'],
    queryFn: getPlaySessionsFn,
    enabled: Boolean(status?.tracking) && hasLanguages,
    refetchInterval: 30_000,
  });
  // Without an answer, Home shows no Anki time. The Anki page and the check-up tell why.
  const { data: anki } = useQuery({
    queryKey: ['anki'],
    queryFn: getAnkiOverviewFn,
    enabled: hasLanguages,
    staleTime: ANKI_STALE_TIME,
    retry: false,
    meta: { silentError: true },
  });
  const quizzes = useQuizTime().filter(({ channel }) => scope === 'both' || (scope === 'stem') !== isLanguageChannel(channel));
  return {
    sessions: hasLanguages ? sessions : [],
    decks: hasLanguages ? (anki?.decks ?? []).filter(hasReviewTime) : [],
    quizzes,
  };
}

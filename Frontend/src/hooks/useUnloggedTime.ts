import { useQuery } from '@tanstack/react-query';
import { getAnkiOverviewFn } from '../api/ankiApi';
import { getPlaySessionsFn } from '../api/programsApi';
import { hasReviewTime } from '../utils/timeToLog';
import { useProgramStatus } from './useProgramStatus';

/** Anki answers slowly while it is busy, so each visit of Home does not ask it again. */
const ANKI_STALE_TIME = 2 * 60_000;

/** The measured time without a log: the play time of the programs, and the reviews of Anki. */
export function useUnloggedTime() {
  const status = useProgramStatus();
  const { data: sessions = [] } = useQuery({
    queryKey: ['programs', 'sessions'],
    queryFn: getPlaySessionsFn,
    enabled: Boolean(status?.tracking),
    refetchInterval: 30_000,
  });
  // Without an answer, Home shows no Anki time. The Anki page and the check-up tell why.
  const { data: anki } = useQuery({
    queryKey: ['anki'],
    queryFn: getAnkiOverviewFn,
    staleTime: ANKI_STALE_TIME,
    retry: false,
    meta: { silentError: true },
  });
  return { sessions, decks: (anki?.decks ?? []).filter(hasReviewTime) };
}

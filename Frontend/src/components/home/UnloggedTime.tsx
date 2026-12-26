import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { NotebookPen } from 'lucide-react';
import { toast } from 'react-toastify';
import { getAnkiOverviewFn, updateAnkiDeckFn } from '../../api/ankiApi';
import { discardPlaySessionFn, getPlaySessionsFn, type IPlaySession } from '../../api/programsApi';
import { createLogOnceFn } from '../../api/trackerApi';
import { useProgramStatus } from '../../hooks/useProgramStatus';
import { useUserDataStore } from '../../store/userData';
import { getApiErrorMessage } from '../../utils/apiError';
import { invalidateChangedLogs, invalidateLogScreenQueries } from '../../utils/logQueryInvalidation';
import { confirmOddLogs, oddReasons, oddText } from '../../utils/oddLog';
import { formatPlayTime } from '../../utils/playTime';
import { plural } from '../../utils/plural';
import { deckToLog, hasReviewTime, newestDecks, sessionToLog, type TimeToLog, type WaitingDeck } from '../../utils/timeToLog';
import AnkiTime from '../anki/AnkiTime';
import PlaySessions from '../programs/PlaySessions';
import Button from '../ui/Button';

/** Anki answers slowly while it is busy, so each visit of Home does not ask it again. */
const ANKI_STALE_TIME = 2 * 60_000;

const toLogs = (sessions: IPlaySession[], decks: WaitingDeck[]) => [
  ...sessions.map(sessionToLog).filter((item) => item !== null),
  ...decks.map(deckToLog),
];

const totalTime = (items: TimeToLog[]) =>
  formatPlayTime(items.reduce((total, { log }) => total + (log.time ?? 0), 0) * 60);

/** The measured time without a log: the play time of the programs, and the reviews of Anki. */
export default function UnloggedTime() {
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
  const decks = (anki?.decks ?? []).filter(hasReviewTime);
  return (
    <>
      <LogAll sessions={sessions} decks={decks} />
      <PlaySessions sessions={sessions} />
      <AnkiTime decks={decks} />
    </>
  );
}

/** The shown time as it is now. The tracker still counts, and a phone can have logged some of it. */
async function readAgain(sessions: IPlaySession[], decks: WaitingDeck[]) {
  const [nowSessions, anki] = await Promise.all([
    sessions.length ? getPlaySessionsFn() : [],
    decks.length ? getAnkiOverviewFn() : null,
  ]);
  const shown = new Set(sessions.map(({ _id }) => _id));
  return toLogs(nowSessions.filter(({ _id }) => shown.has(_id)), newestDecks(decks, anki?.decks ?? []));
}

/** Saves the log, then takes its time off the list. */
async function saveTime({ key, id, until, log }: TimeToLog) {
  await createLogOnceFn(oddReasons(log).length ? { ...log, checked: ['odd'] } : log, key);
  if (until === undefined) await discardPlaySessionFn(id);
  else await updateAnkiDeckFn(id, { loggedUntil: until });
}

function LogAll({ sessions, decks }: { sessions: IPlaySession[]; decks: WaitingDeck[] }) {
  const queryClient = useQueryClient();
  const username = useUserDataStore((state) => state.user?.username);
  const items = toLogs(sessions, decks);

  const logAll = useMutation({
    mutationFn: async () => {
      const now = await readAgain(sessions, decks);
      const questions = now.flatMap(({ name, log }) => oddReasons(log).map((reason) => `${name}: ${oddText(reason)}`));
      if (questions.length && !(await confirmOddLogs(questions))) return;
      const failed: string[] = [];
      let problem: unknown;
      for (const item of now) {
        try {
          await saveTime(item);
        } catch (error) {
          failed.push(item.name);
          problem = error;
        }
      }
      for (const type of new Set(now.map(({ log }) => log.type))) invalidateLogScreenQueries(queryClient, type, username);
      invalidateChangedLogs(queryClient);
      const done = now.length - failed.length;
      if (failed.length)
        toast.error(`${done} of ${now.length} logged. Still in the list: ${failed.join(', ')}. ${getApiErrorMessage(problem)}`);
      else if (done) toast.success(`${done} ${plural(done, 'log', 'logs')} saved, ${totalTime(now)}`);
    },
    onError: (error) => toast.error(getApiErrorMessage(error)),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ['programs', 'sessions'] }),
        queryClient.invalidateQueries({ queryKey: ['anki'] }),
      ]),
  });

  // One row has its own button.
  if (items.length < 2 && !logAll.isPending) return null;
  return (
    <section className="surface flex items-center justify-between gap-3 px-4 py-3" aria-label="Time to log">
      <h2 className="font-semibold tabular-nums">
        {items.length} not logged, {totalTime(items)}
      </h2>
      <Button size="sm" variant="primary" loading={logAll.isPending} onClick={() => logAll.mutate()}>
        <NotebookPen className="size-4" />
        Log all
      </Button>
    </section>
  );
}

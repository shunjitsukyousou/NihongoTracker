import { useMutation, useQueryClient } from '@tanstack/react-query';
import { NotebookPen, Trash2 } from 'lucide-react';
import { toast } from 'react-toastify';
import { getAnkiOverviewFn, updateAnkiDeckFn } from '../../api/ankiApi';
import { discardPlaySessionFn, getPlaySessionsFn, takeLoggedPartFn } from '../../api/programsApi';
import { getQuizTimeFn, markQuizTimeFn, quizKeys, type QuizTime } from '../../api/quizApi';
import { addStemLogFn } from '../../api/stemApi';
import { createLogOnceFn } from '../../api/trackerApi';
import { useToday } from '../../hooks/useToday';
import { useUnloggedTime } from '../../hooks/useUnloggedTime';
import QuizTimes from '../../quiz/components/QuizTimes';
import { invalidateStem } from '../../stem/queryKeys';
import { useUserDataStore } from '../../store/userData';
import { getApiErrorMessage } from '../../utils/apiError';
import { confirmDialog } from '../../utils/confirmDialog';
import { invalidateChangedLogs, invalidateLogScreenQueries } from '../../utils/logQueryInvalidation';
import { confirmOddLogs, oddReasons, oddText } from '../../utils/oddLog';
import { formatPlayTime, measuredMinutes } from '../../utils/playTime';
import { plural } from '../../utils/plural';
import {
  deckToLog,
  newestDecks,
  quizToLog,
  sessionToLog,
  type StemTimeToLog,
  type TimeToLog,
} from '../../utils/timeToLog';
import AnkiTime from '../anki/AnkiTime';
import PlaySessions from '../programs/PlaySessions';
import Button from '../ui/Button';

type Item = TimeToLog | StemTimeToLog;
type Unlogged = ReturnType<typeof useUnloggedTime>;

const toLogs = ({ sessions, decks, quizzes }: Unlogged, { today, zone }: ReturnType<typeof useToday>): Item[] => [
  ...sessions.map(sessionToLog).filter((item) => item !== null),
  ...decks.map(deckToLog),
  ...quizzes.map((time) => quizToLog(time, today, zone)),
];

const minutesOf = (item: Item) => ('stemLog' in item ? item.stemLog.minutes : (item.log.time ?? 0));

const totalTime = (items: Item[]) => formatPlayTime(items.reduce((total, item) => total + minutesOf(item), 0) * 60);

/** The minutes of each row, also of the ones that "Log all" leaves out. */
const rowMinutes = ({ sessions, decks, quizzes }: Unlogged) =>
  [...sessions.map(({ seconds }) => seconds), ...decks.map(({ pending }) => pending.time / 1000), ...quizzes.map(({ seconds }) => seconds)]
    .map(measuredMinutes);

/** The measured time without a log: the play time of the programs, the reviews of Anki, and the quizzes. */
export default function UnloggedTime() {
  const unlogged = useUnloggedTime();
  return (
    <>
      <AllTime unlogged={unlogged} />
      <PlaySessions sessions={unlogged.sessions} />
      <AnkiTime decks={unlogged.decks} />
      <QuizTimes times={unlogged.quizzes} />
    </>
  );
}

/** The shown time as it is now. The tracker still counts, and a phone can have logged some of it. */
async function readAgain({ sessions, decks, quizzes }: Unlogged): Promise<Unlogged> {
  const [nowSessions, anki, nowQuizzes] = await Promise.all([
    sessions.length ? getPlaySessionsFn() : [],
    decks.length ? getAnkiOverviewFn() : null,
    quizzes.length ? getQuizTimeFn() : [],
  ]);
  const shown = new Set(sessions.map(({ _id }) => _id));
  const placeOf = ({ day, channel }: QuizTime) => `${day} ${channel}`;
  const shownQuizzes = new Set(quizzes.map(placeOf));
  return {
    sessions: nowSessions.filter(({ _id }) => shown.has(_id)),
    decks: newestDecks(decks, anki?.decks ?? []),
    quizzes: nowQuizzes.filter((time) => shownQuizzes.has(placeOf(time))),
  };
}

/** Saves the log, then takes its time off the list. */
async function saveTime(item: Item) {
  if ('stemLog' in item) {
    await addStemLogFn(item.stemLog, item.key);
    return markQuizTimeFn(item.reports);
  }
  const { key, id, part, until, reports, log } = item;
  await createLogOnceFn(oddReasons(log).length ? { ...log, checked: ['odd'] } : log, key);
  if (reports) await markQuizTimeFn(reports);
  else if (part) await takeLoggedPartFn(part);
  else await updateAnkiDeckFn(id, { loggedUntil: until });
  return undefined;
}

/** Takes the shown time off the list without a log. Time that came after it stays. */
const deleteTimes = ({ sessions, decks, quizzes }: Unlogged) =>
  Promise.allSettled([
    ...sessions.map(({ _id }) => discardPlaySessionFn(_id)),
    ...decks.map(({ _id, pending }) => updateAnkiDeckFn(_id, { loggedUntil: pending.until })),
    ...(quizzes.length ? [markQuizTimeFn(quizzes.flatMap(({ reports }) => reports))] : []),
  ]);

/** The buttons that log or delete all rows at once. */
function AllTime({ unlogged }: { unlogged: Unlogged }) {
  const queryClient = useQueryClient();
  const username = useUserDataStore((state) => state.user?.username);
  const day = useToday();
  const items = toLogs(unlogged, day);
  const rows = rowMinutes(unlogged);
  const total = formatPlayTime(rows.reduce((sum, minutes) => sum + minutes, 0) * 60);
  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ['programs', 'sessions'] }),
      queryClient.invalidateQueries({ queryKey: ['anki'] }),
      queryClient.invalidateQueries({ queryKey: quizKeys.time }),
    ]);

  const logAll = useMutation({
    mutationFn: async () => {
      const now = toLogs(await readAgain(unlogged), day);
      const questions = now.flatMap((item) =>
        'stemLog' in item ? [] : oddReasons(item.log).map((reason) => `${item.name}: ${oddText(reason)}`),
      );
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
      if (now.some((item) => 'stemLog' in item)) void invalidateStem(queryClient);
      for (const type of new Set(now.flatMap((item) => ('stemLog' in item ? [] : [item.log.type])))) invalidateLogScreenQueries(queryClient, type, username);
      invalidateChangedLogs(queryClient);
      const done = now.length - failed.length;
      if (failed.length)
        toast.error(`${done} of ${now.length} logged. Still in the list: ${failed.join(', ')}. ${getApiErrorMessage(problem)}`);
      else if (done) toast.success(`${done} ${plural(done, 'log', 'logs')} saved, ${totalTime(now)}`);
    },
    onError: (error) => toast.error(getApiErrorMessage(error)),
    onSettled: refresh,
  });

  const deleteAll = useMutation({
    mutationFn: async (shown: Unlogged) => {
      const failed = (await deleteTimes(shown)).find((result) => result.status === 'rejected');
      if (failed) throw failed.reason;
    },
    onError: (error) => toast.error(getApiErrorMessage(error)),
    onSettled: refresh,
  });
  const confirmDelete = async () => {
    const stays = [unlogged.decks.length && 'Anki reviews', unlogged.quizzes.length && 'quiz reports'].filter(Boolean).join(' and ');
    const message = `Delete all ${rows.length} times (${total}) without a log?${stays && ` The ${stays} stay.`}`;
    if (await confirmDialog(message, { destructive: true, confirmLabel: 'Delete all' })) deleteAll.mutate(unlogged);
  };

  // One row has its own buttons.
  if (rows.length < 2 && !logAll.isPending && !deleteAll.isPending) return null;
  return (
    <section className="surface flex items-center justify-between gap-3 px-4 py-3" aria-label="Time to log">
      <h2 className="font-semibold tabular-nums">
        {rows.length} not logged, {total}
      </h2>
      <div className="flex shrink-0 gap-3">
        {(items.length > 0 || logAll.isPending) && (
          <Button size="sm" variant="primary" loading={logAll.isPending} disabled={deleteAll.isPending} onClick={() => logAll.mutate()}>
            <NotebookPen className="size-4" />
            Log all
          </Button>
        )}
        <Button size="sm" appearance="ghost" loading={deleteAll.isPending} disabled={logAll.isPending} onClick={() => void confirmDelete()}>
          <Trash2 className="size-4" />
          Delete all
        </Button>
      </div>
    </section>
  );
}

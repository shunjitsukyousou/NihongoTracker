import { useMutation, useQueryClient } from '@tanstack/react-query';
import { NotebookPen } from 'lucide-react';
import { toast } from 'react-toastify';
import { getAnkiOverviewFn, updateAnkiDeckFn, type IAnkiDeck } from '../../api/ankiApi';
import { createLogOnceFn } from '../../api/trackerApi';
import { useOpenLog } from '../../hooks/useLogStart';
import { useUserDataStore } from '../../store/userData';
import { getApiErrorMessage } from '../../utils/apiError';
import { invalidateChangedLogs, invalidateLogScreenQueries } from '../../utils/logQueryInvalidation';
import { ankiStart } from '../../utils/logStart';
import { askAboutOddLog } from '../../utils/oddLog';
import { formatPlayTime } from '../../utils/playTime';
import { deckToLog, hasReviewTime, newestDecks, type WaitingDeck } from '../../utils/timeToLog';
import Button from '../ui/Button';

/** Saves the review time of a deck at once. Without review time, it opens the log page for a typed time. */
export default function AnkiLogButton({ deck }: { deck: IAnkiDeck }) {
  const queryClient = useQueryClient();
  const username = useUserDataStore((state) => state.user?.username);
  const openLog = useOpenLog();

  const save = useMutation({
    mutationFn: async (shown: WaitingDeck) => {
      // The page can be some minutes old, and a phone can have logged the time.
      const [newest] = newestDecks([shown], (await getAnkiOverviewFn()).decks);
      if (!newest) {
        toast.info(`${shown.name} has no time to log anymore`);
        return;
      }
      const { key, id, until, log } = deckToLog(newest);
      const marks = await askAboutOddLog(log);
      if (!marks) return;
      await createLogOnceFn({ ...log, ...marks }, key);
      invalidateLogScreenQueries(queryClient, log.type, username);
      invalidateChangedLogs(queryClient);
      await updateAnkiDeckFn(id, { loggedUntil: until });
      toast.success(`${newest.name}: ${formatPlayTime(newest.pending.time / 1000)} logged`);
    },
    onError: (error) => toast.error(getApiErrorMessage(error)),
    // The button waits for the new time, so a second press cannot send the old one.
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['anki'] }),
  });

  return (
    <Button
      size="sm"
      variant="primary"
      loading={save.isPending}
      onClick={() => (hasReviewTime(deck) ? save.mutate(deck) : openLog(ankiStart(deck)))}
    >
      <NotebookPen className="size-4" />
      Log
    </Button>
  );
}

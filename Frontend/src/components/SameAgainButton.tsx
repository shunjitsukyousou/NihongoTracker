import { useRef } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Repeat } from 'lucide-react';
import { toast } from 'react-toastify';
import { createLogOnceFn, deleteLogFn } from '../api/trackerApi';
import { useTitleLogs } from '../hooks/useTitleLogs';
import { useFinishCardStore } from '../store/finishCard';
import { useLogCelebrationStore } from '../store/logCelebration';
import { useUserDataStore } from '../store/userData';
import type { ICreateLog, ILog, IMediaDocument } from '../types';
import { getApiErrorMessage } from '../utils/apiError';
import { logLanguage } from '../utils/immersionLanguages';
import { invalidateLogScreenQueries } from '../utils/logQueryInvalidation';
import { textLang } from '../utils/mediaTitle';
import { askAboutOddLog } from '../utils/oddLog';
import { newOperationId } from '../utils/operationId';
import { canRepeat, sameAgain, titleAgain } from '../utils/sameAgain';
import { invalidateSocialQueries } from '../utils/socialQueries';
import Button from './ui/Button';

/** The time to press Undo. */
const UNDO_MS = 8000;

interface SameAgainButtonProps {
  /** The last log of its title. */
  log: ILog;
  again: NonNullable<ReturnType<typeof sameAgain>>;
  title: string;
  /** Fills the width of its column. */
  block?: boolean;
  onChanged?: () => void;
}

/** Saves the last log of a title again, as a log of now. */
export default function SameAgainButton({ log, again, title, block = false, onChanged }: SameAgainButtonProps) {
  const queryClient = useQueryClient();
  const username = useUserDataStore((state) => state.user?.username);
  // A press after a lost answer sends the same key, so it gives the same log.
  const key = useRef(newOperationId());

  const refresh = async () => {
    // The page of the title completes it from its logs, so they must be new before its status is.
    await queryClient.invalidateQueries({
      predicate: ({ queryKey }) => queryKey.includes('logs') || queryKey[0] === 'recentLogs',
    });
    void invalidateSocialQueries(queryClient);
    invalidateLogScreenQueries(queryClient, log.type, username);
    onChanged?.();
  };

  const undo = async (id: string) => {
    try {
      await deleteLogFn(id);
      if (log.mediaId) useFinishCardStore.getState().drop(log.mediaId);
      useLogCelebrationStore.getState().close();
      toast.success('Log removed');
      await refresh();
    } catch (error) {
      toast.error(getApiErrorMessage(error));
    }
  };

  const save = useMutation({
    mutationFn: async () => {
      const marks = await askAboutOddLog({ type: log.type, ...again.amounts });
      if (!marks) return null;
      const repeat: ICreateLog = {
        type: log.type,
        mediaId: log.mediaId,
        description: '',
        ...again.amounts,
        date: new Date(),
        language: logLanguage(log),
        isAdult: false,
        ...marks,
      };
      return createLogOnceFn(repeat, key.current);
    },
    onSuccess: async (saved) => {
      if (!saved) return;
      key.current = newOperationId();
      toast.success(
        <span className="flex flex-wrap items-center gap-x-3">
          <span>
            <span lang={textLang(title, logLanguage(log))}>{title}</span>: {again.text}
          </span>
          <button type="button" className="link font-semibold" onClick={() => void undo(saved._id)}>
            Undo
          </button>
        </span>,
        { autoClose: UNDO_MS },
      );
      // The button waits for the new last log, or a second press could pass the end of the title.
      await refresh();
    },
    onError: (error) => toast.error(getApiErrorMessage(error)),
  });

  return (
    <Button
      size={block ? 'md' : 'sm'}
      appearance={block ? 'outline' : 'ghost'}
      block={block}
      loading={save.isPending}
      title="Same again"
      aria-label={`Same again for ${title}: ${again.text}`}
      onClick={() => save.mutate()}
    >
      <Repeat className="h-4 w-4" aria-hidden="true" />
      {again.text}
    </Button>
  );
}

/** The button on the page of a title. */
export function TitleAgain({ media, title }: { media: IMediaDocument; title: string }) {
  const username = useUserDataStore((state) => state.user?.username);
  const { data: logs } = useTitleLogs(username, media, canRepeat(media.type));
  const found = logs && titleAgain(logs, media);
  return found ? <SameAgainButton block log={found.last} again={found.again} title={title} /> : null;
}

import { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { NotebookPen, Target, Trash2 } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import MediaCover from '../home/MediaCover';
import SmallWindowButton from '../smallWindow/SmallWindowButton';
import TargetForm from '../target/TargetForm';
import Button from '../ui/Button';
import Modal from '../ui/Modal';
import { CUSTOM_PROGRAM, discardPlaySessionFn, type IPlaySession } from '../../api/programsApi';
import { useDateFormatting } from '../../hooks/useDateFormatting';
import { useOpenLog } from '../../hooks/useLogStart';
import { useSessionTarget } from '../../hooks/useSessionTarget';
import { getApiErrorMessage } from '../../utils/apiError';
import { confirmDialog } from '../../utils/confirmDialog';
import { playSessionStart } from '../../utils/logStart';
import { titleLang } from '../../utils/mediaTitle';
import { plural } from '../../utils/plural';
import { formatPlayTime, playTargetSource } from '../../utils/playTime';
import { LOG_SESSION } from '../../utils/smallWindow';

/** The play time that the focus tracker counted and the user did not log yet. */
export default function PlaySessions({ sessions }: { sessions: IPlaySession[] }) {
  const queryClient = useQueryClient();
  const { formatDateTime } = useDateFormatting();
  const openLog = useOpenLog();

  // The small window opens Home with the session that the user wants to log.
  const [params] = useSearchParams();
  const wanted = sessions.find(({ _id }) => _id === params.get(LOG_SESSION));
  useEffect(() => {
    // The way back must not open the form again.
    if (wanted) openLog(playSessionStart(wanted), { replace: true });
  }, [wanted, openLog]);

  const discard = useMutation({
    mutationFn: discardPlaySessionFn,
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['programs', 'sessions'] }),
    onError: (error) => toast.error(getApiErrorMessage(error)),
  });

  const confirmDiscard = async (session: IPlaySession) => {
    const message = `Discard ${formatPlayTime(session.seconds)} of tracked time? It is not logged.`;
    if (await confirmDialog(message, { destructive: true, confirmLabel: 'Discard' })) {
      discard.mutate(session._id);
    }
  };

  if (sessions.length === 0) return null;

  return (
    <>
      {sessions.map((session) => (
        <section
          key={session._id}
          className="surface flex min-w-0 items-center gap-3 px-4 py-3"
          aria-label={`Tracked time of ${session.media.title.contentTitleNative}`}
        >
          <MediaCover
            type={session.type === CUSTOM_PROGRAM ? (session.logType ?? 'other') : session.type}
            media={session.media}
            className="h-14 w-10"
          />
          <div className="min-w-0 flex-1">
            <Link
              to={session.type === CUSTOM_PROGRAM ? '/programs' : `/${session.type}/${session.mediaId}`}
              className="link-hover block truncate font-medium"
              lang={titleLang(session.media)}
            >
              {session.media.title.contentTitleNative}
            </Link>
            <p className="text-xs text-base-content/70">
              {formatPlayTime(session.seconds)} played, not logged ·{' '}
              {session.characters ? (
                <>
                  {`${session.characters.toLocaleString()} ${plural(session.characters, 'character', 'characters')} read`}{' '}
                  ·{' '}
                </>
              ) : null}
              {`Started ${formatDateTime(session.startedAt)}`}
            </p>
          </div>
          {session.open && (
            <>
              <span className="badge badge-success badge-sm">Tracking</span>
              <TargetButton session={session} />
              <SmallWindowButton />
            </>
          )}
          <Button size="sm" variant="primary" onClick={() => openLog(playSessionStart(session))}>
            <NotebookPen className="size-4" />
            Log
          </Button>
          <Button
            size="sm"
            appearance="ghost"
            shape="square"
            aria-label="Discard"
            title="Discard"
            disabled={discard.isPending}
            onClick={() => void confirmDiscard(session)}
          >
            <Trash2 className="size-4" />
          </Button>
        </section>
      ))}
    </>
  );
}

/** The small window has no button for the target, so it is here. */
function TargetButton({ session }: { session: IPlaySession }) {
  const [isOpen, setOpen] = useState(false);
  return (
    <>
      <Button size="sm" shape="square" aria-label="Target" title="Target" onClick={() => setOpen(true)}>
        <Target className="size-4" />
      </Button>
      {isOpen && <TargetModal session={session} onClose={() => setOpen(false)} />}
    </>
  );
}

function TargetModal({ session, onClose }: { session: IPlaySession; onClose: () => void }) {
  const source = playTargetSource(session);
  const target = useSessionTarget(source);
  return (
    <Modal open size="sm" title="Target" onClose={onClose}>
      <TargetForm source={source} target={target} onClose={onClose} />
    </Modal>
  );
}

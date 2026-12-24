import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { NotebookPen, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import Button from '../ui/Button';
import QuickLog, { type QuickLogInitialValues } from '../QuickLog';
import type { IMediaDocument } from '../../types';
import { CUSTOM_PROGRAM, discardPlaySessionFn, getPlaySessionsFn, type IPlaySession } from '../../api/programsApi';
import { useProgramStatus } from '../../hooks/useProgramStatus';
import { useDateFormatting } from '../../hooks/useDateFormatting';
import { getApiErrorMessage } from '../../utils/apiError';
import { confirmDialog } from '../../utils/confirmDialog';
import { titleLang } from '../../utils/mediaTitle';
import { plural } from '../../utils/plural';
import { formatPlayTime } from '../../utils/playTime';

/** Logs at least one minute, like the session timer. */
function logValues(session: IPlaySession): QuickLogInitialValues {
  const total = Math.max(1, Math.round(session.seconds / 60));
  const time = {
    hours: Math.floor(total / 60),
    minutes: total % 60,
    startedAt: session.startedAt,
    endedAt: session.lastSeenAt,
    ...(session.characters ? { chars: session.characters } : {}),
  };
  // A custom program has no title, so its log uses the name as the description.
  return session.type === CUSTOM_PROGRAM
    ? { ...time, type: session.logType ?? 'other', description: session.media.title.contentTitleNative }
    : time;
}

/** The play time that the focus tracker counted and the user did not log yet. */
export default function PlaySessions() {
  const queryClient = useQueryClient();
  const { formatDateTime } = useDateFormatting();
  const status = useProgramStatus();
  const [logging, setLogging] = useState<IPlaySession | null>(null);

  const sessions = useQuery({
    queryKey: ['programs', 'sessions'],
    queryFn: getPlaySessionsFn,
    enabled: Boolean(status?.tracking),
    refetchInterval: 30_000,
  });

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

  const list = sessions.data ?? [];
  if (!status?.tracking || list.length === 0) return null;

  return (
    <>
      {list.map((session) => (
        <section
          key={session._id}
          className="surface flex min-w-0 items-center gap-3 px-4 py-3"
          aria-label={`Tracked time of ${session.media.title.contentTitleNative}`}
        >
          {session.media.contentImage ? (
            <img
              src={session.media.contentImage}
              alt=""
              className="h-14 w-10 shrink-0 rounded-box object-cover"
            />
          ) : null}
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
          {session.open && <span className="badge badge-success badge-sm">Tracking</span>}
          <Button size="sm" variant="primary" onClick={() => setLogging(session)}>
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
      <QuickLog
        open={logging !== null}
        onClose={() => setLogging(null)}
        media={logging && logging.type !== CUSTOM_PROGRAM ? (logging.media as IMediaDocument) : undefined}
        initialValues={logging ? logValues(logging) : undefined}
        onLogged={async () => {
          if (logging) await discardPlaySessionFn(logging._id).catch(() => undefined);
          setLogging(null);
          await queryClient.invalidateQueries({ queryKey: ['programs', 'sessions'] });
        }}
      />
    </>
  );
}

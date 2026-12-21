import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'react-toastify';
import { MonitorPlay, NotebookPen, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import Button from '../ui/Button';
import QuickLog, { type QuickLogInitialValues } from '../QuickLog';
import OfflineImage from '../OfflineImage';
import type { IMediaDocument } from '../../types';
import { CUSTOM_PROGRAM, discardPlaySessionFn, getPlaySessionsFn, type IPlaySession } from '../../api/programsApi';
import { useProgramStatus } from '../../hooks/useProgramStatus';
import { useDateFormatting } from '../../hooks/useDateFormatting';
import { getApiErrorMessage } from '../../utils/apiError';
import { confirmDialog } from '../../utils/confirmDialog';

/** Logs at least one minute, like the session timer. */
function logValues(session: IPlaySession): QuickLogInitialValues {
  const total = Math.max(1, Math.round(session.seconds / 60));
  const time = {
    hours: Math.floor(total / 60),
    minutes: total % 60,
    ...(session.characters ? { chars: session.characters } : {}),
  };
  // A custom program has no title, so its log uses the name as the description.
  return session.type === CUSTOM_PROGRAM
    ? { ...time, type: session.logType ?? 'other', description: session.media.title.contentTitleNative }
    : time;
}

function duration(seconds: number) {
  const minutes = Math.max(1, Math.round(seconds / 60));
  const hours = Math.floor(minutes / 60);
  return hours > 0 ? `${hours} h ${minutes % 60} min` : `${minutes} min`;
}

/** The play time that the focus tracker counted and the user did not log yet. */
export default function PlaySessions() {
  const { t } = useTranslation('desktop');
  const queryClient = useQueryClient();
  const { formatDateTime } = useDateFormatting();
  const status = useProgramStatus();
  const [logging, setLogging] = useState<IPlaySession | null>(null);

  const sessions = useQuery({
    queryKey: ['programs', 'sessions'],
    queryFn: getPlaySessionsFn,
    enabled: Boolean(status?.tracking),
    refetchInterval: 30_000,
    meta: { persist: false },
  });

  const discard = useMutation({
    mutationFn: discardPlaySessionFn,
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['programs', 'sessions'] }),
    onError: (error) => toast.error(getApiErrorMessage(error)),
  });

  const confirmDiscard = async (session: IPlaySession) => {
    const message = t('programs.sessions.discardConfirm', { time: duration(session.seconds) });
    if (await confirmDialog(message, { destructive: true, confirmLabel: t('programs.sessions.discard') })) {
      discard.mutate(session._id);
    }
  };

  const list = sessions.data ?? [];
  if (!status?.tracking || list.length === 0) return null;

  return (
    <section className="card surface">
      <div className="card-body gap-3">
        <h2 className="card-title text-base">
          <MonitorPlay className="size-5 text-primary" />
          {t('programs.sessions.title')}
        </h2>
        <ul className="space-y-2">
          {list.map((session) => (
            <li key={session._id} className="surface-muted flex items-center gap-3 p-3">
              {session.media.contentImage ? (
                <OfflineImage
                  src={session.media.contentImage}
                  alt=""
                  className="h-14 w-10 shrink-0 rounded-box object-cover"
                />
              ) : null}
              <div className="min-w-0 flex-1">
                <Link
                  to={session.type === CUSTOM_PROGRAM ? '/programs' : `/${session.type}/${session.mediaId}`}
                  className="link-hover block truncate font-medium"
                >
                  {session.media.title.contentTitleNative}
                </Link>
                <p className="text-xs text-base-content/70">
                  {duration(session.seconds)} ·{' '}
                  {session.characters ? (
                    <>
                      {t('programs.sessions.characters', {
                        count: session.characters,
                        formatted: session.characters.toLocaleString(),
                      })}{' '}
                      ·{' '}
                    </>
                  ) : null}
                  {t('programs.sessions.startedAt', { date: formatDateTime(session.startedAt) })}
                </p>
              </div>
              {session.open && <span className="badge badge-success badge-sm">{t('programs.sessions.tracking')}</span>}
              <Button size="sm" variant="primary" onClick={() => setLogging(session)}>
                <NotebookPen className="size-4" />
                {t('programs.sessions.log')}
              </Button>
              <Button
                size="sm"
                appearance="ghost"
                shape="square"
                aria-label={t('programs.sessions.discard')}
                title={t('programs.sessions.discard')}
                disabled={discard.isPending}
                onClick={() => void confirmDiscard(session)}
              >
                <Trash2 className="size-4" />
              </Button>
            </li>
          ))}
        </ul>
      </div>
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
    </section>
  );
}

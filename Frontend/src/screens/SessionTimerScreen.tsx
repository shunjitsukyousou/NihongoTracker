import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Pause, Play, Square, Timer, NotebookPen } from 'lucide-react';
import QuickLog, { type QuickLogInitialValues } from '../components/QuickLog';
import Button from '../components/ui/Button';
import Modal from '../components/ui/Modal';
import { PageLoader } from '../components/ui/Spinner';
import { buttonClass } from '../components/ui/buttons';
import useSessionElapsed, { formatSessionTime } from '../hooks/useSessionElapsed';
import {
  pauseSessionTimer,
  resumeSessionTimer,
  stopSessionTimer,
  useImmersionSession,
  useSessionTimerStore,
} from '../store/sessionTimer';
import { isProblemTimer, sessionElapsedMs, type ImmersionSession } from '../utils/sessionTimer';
import { momentText } from '../utils/logTimes';
import { titleLang } from '../utils/mediaTitle';
import { sessionMediaDocument } from '../hooks/useStartSession';
import { MEDIA_TYPE_LABELS } from '../constants/labels';

/** The values of a paused session. It logs at least one minute. */
function sessionLogValues(session: ImmersionSession): QuickLogInitialValues {
  const total = Math.max(1, Math.floor(sessionElapsedMs(session) / 60000));
  return {
    hours: Math.floor(total / 60),
    minutes: total % 60,
    startedAt: momentText(session.startedAt),
    endedAt: momentText(session.pausedAt),
  };
}

export default function SessionTimerScreen() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const state = useImmersionSession();
  const ready = useSessionTimerStore((store) => store.ready);
  const elapsed = useSessionElapsed(state);
  const [logValues, setLogValues] = useState<QuickLogInitialValues | null>(null);
  const [discardOpen, setDiscardOpen] = useState(false);

  const mediaKey = state ? `${state.media.type}:${state.media.contentId}` : '';
  const media = useMemo(
    () => (state ? sessionMediaDocument(state.media) : undefined),
    // Rebuild the document only for another media, so QuickLog keeps its form.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [mediaKey]
  );

  const openLog = () => {
    const paused = state?.runningSince ? pauseSessionTimer() : state;
    if (paused && !isProblemTimer(paused)) setLogValues(sessionLogValues(paused));
  };

  // The Log button of the session bar opens this screen with ?log=1.
  const wantsLog = searchParams.get('log') === '1';
  useEffect(() => {
    if (!wantsLog || !ready) return;
    setSearchParams({}, { replace: true });
    if (state) openLog();
    // Run once for each Log action.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wantsLog, ready]);

  const discard = () => {
    stopSessionTimer();
    if (window.history.state?.idx > 0) navigate(-1);
    else navigate('/', { replace: true });
  };

  if (!ready) return <PageLoader />;

  if (!state) {
    return (
      <div className="mx-auto min-h-screen w-full max-w-3xl px-4 pt-28 pb-8">
        <div className="surface flex flex-col items-center gap-3 p-6 text-center">
          <Timer className="h-10 w-10 text-base-content/70" />
          <h2 className="text-lg font-semibold">No active session</h2>
          <p className="text-sm text-base-content/70">Start a session from a media page or from Quick log.</p>
          <Link to="/" replace className={buttonClass({ variant: 'primary' })}>
            Go to Home
          </Link>
        </div>
      </div>
    );
  }

  const running = Boolean(state.runningSince);
  const cover = state.media.coverImage || state.media.contentImage;
  const blurred =
    state.media.type === 'vn' ? state.media.isAdultImage : state.media.isAdult;
  const startedAt = new Date(state.startedAt).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });

  return (
    <div className="mx-auto min-h-screen w-full max-w-3xl space-y-4 px-4 pt-28 pb-8">
      <Link
        to={`/${state.media.type}/${state.media.contentId}`}
        className="surface flex items-center gap-4 p-4"
      >
        {cover && (
          <img
            src={cover}
            alt=""
            className={`h-24 w-16 shrink-0 rounded-box object-cover ${blurred ? 'blur-sm' : ''}`}
          />
        )}
        <div className="min-w-0">
          <p className="text-xs uppercase tracking-wide text-base-content/70">
            {MEDIA_TYPE_LABELS[state.media.type]}
          </p>
          <h2 className="line-clamp-2 font-semibold" lang={titleLang(state.media)}>{state.title}</h2>
          <p className="text-xs text-base-content/70">
            {`Started at ${startedAt}`}
          </p>
        </div>
      </Link>

      <section className="surface flex flex-col items-center gap-2 px-4 py-8">
        <span
          className={`badge ${running ? 'badge-success' : 'badge-warning'}`}
        >
          {running ? 'In progress' : 'Paused'}
        </span>
        <p
          className="font-mono text-[3.5rem] leading-none font-bold tabular-nums"
          aria-live="off"
        >
          {formatSessionTime(elapsed)}
        </p>
      </section>

      <div className="grid gap-3">
        <Button
          size="lg"
          block
          appearance={running ? 'outline' : 'solid'}
          variant={running ? 'default' : 'primary'}
          onClick={() => (running ? pauseSessionTimer() : resumeSessionTimer())}
        >
          {running ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5" />}
          {running ? 'Pause' : 'Resume'}
        </Button>
        <Button variant="primary" size="lg" block onClick={() => openLog()}>
          <NotebookPen className="h-5 w-5" />
          Log session
        </Button>
        <Button
          appearance="ghost"
          variant="error"
          block
          onClick={() => setDiscardOpen(true)}
        >
          <Square className="h-4 w-4" />
          Discard
        </Button>
      </div>

      <QuickLog
        open={logValues !== null}
        onClose={() => setLogValues(null)}
        media={media}
        initialValues={logValues ?? undefined}
        allowTimer={false}
        onLogged={() => {
          stopSessionTimer();
          navigate('/', { replace: true });
        }}
      />

      <Modal
        open={discardOpen}
        onClose={() => setDiscardOpen(false)}
        title="Discard this session?"
        actions={
          <>
            <Button appearance="ghost" onClick={() => setDiscardOpen(false)}>
              Keep session
            </Button>
            <Button variant="error" onClick={() => discard()}>
              Discard
            </Button>
          </>
        }
      >
        <p>The timer stops and its time is not logged.</p>
      </Modal>
    </div>
  );
}

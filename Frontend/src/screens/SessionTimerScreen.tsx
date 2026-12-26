import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Pause, Play, Square, Timer, NotebookPen } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { getUserLogsFn } from '../api/trackerApi';
import ForgottenTimerModal from '../components/ForgottenTimerModal';
import QuickLog, { type QuickLogInitialValues } from '../components/QuickLog';
import SmallWindowButton from '../components/smallWindow/SmallWindowButton';
import SessionTarget from '../components/target/SessionTarget';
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
import { useUserDataStore } from '../store/userData';
import {
  LONG_SESSION_MINUTES,
  isForgottenSession,
  sessionLogValues,
  sessionMinutes,
  usualMinutes,
} from '../utils/forgottenTimer';
import { isProblemTimer, sessionTargetSource, type ImmersionSession } from '../utils/sessionTimer';
import { titleLang } from '../utils/mediaTitle';
import { sessionMediaDocument } from '../hooks/useStartSession';
import { MEDIA_TYPE_LABELS } from '../constants/labels';

export default function SessionTimerScreen() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const state = useImmersionSession();
  const ready = useSessionTimerStore((store) => store.ready);
  const elapsed = useSessionElapsed(state);
  const [logValues, setLogValues] = useState<QuickLogInitialValues | null>(null);
  /** The paused session that waits for its real time. */
  const [forgotten, setForgotten] = useState<{ session: ImmersionSession; usual: number | null } | null>(null);
  const [isChecking, setIsChecking] = useState(false);
  const queryClient = useQueryClient();
  const username = useUserDataStore((store) => store.user?.username);
  const [discardOpen, setDiscardOpen] = useState(false);

  const mediaKey = state ? `${state.media.type}:${state.media.contentId}` : '';
  const media = useMemo(
    () => (state ? sessionMediaDocument(state.media) : undefined),
    // Rebuild the document only for another media, so QuickLog keeps its form.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [mediaKey]
  );

  const readUsual = async ({ type, contentId }: ImmersionSession['media']) => {
    try {
      const params = { type, limit: 100 };
      const logs = await queryClient.fetchQuery({
        queryKey: ['logs', username, 'usualTime', params],
        queryFn: () => getUserLogsFn(username!, params),
        meta: { silentError: true },
      });
      return usualMinutes(logs, contentId);
    } catch {
      return null;
    }
  };

  const openLog = async () => {
    const paused = state?.runningSince ? pauseSessionTimer() : state;
    if (!paused || isProblemTimer(paused)) return;
    const minutes = sessionMinutes(paused);
    if (minutes > LONG_SESSION_MINUTES) {
      setIsChecking(true);
      const usual = await readUsual(paused.media);
      setIsChecking(false);
      if (isForgottenSession(minutes, usual)) return setForgotten({ session: paused, usual });
    }
    setLogValues(sessionLogValues(paused));
  };

  // The Log button of the session bar opens this screen with ?log=1.
  const wantsLog = searchParams.get('log') === '1';
  useEffect(() => {
    if (!wantsLog || !ready) return;
    setSearchParams({}, { replace: true });
    if (state) void openLog();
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
      <div className="flex justify-end empty:hidden">
        <SmallWindowButton />
      </div>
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
        <div className="mt-2 w-full max-w-sm">
          <SessionTarget source={sessionTargetSource(state, elapsed)} />
        </div>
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
        <Button variant="primary" size="lg" block loading={isChecking} onClick={() => void openLog()}>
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

      {forgotten && (
        <ForgottenTimerModal
          minutes={sessionMinutes(forgotten.session)}
          usual={forgotten.usual}
          onClose={() => setForgotten(null)}
          onSelect={(minutes) => {
            setForgotten(null);
            setLogValues({ ...sessionLogValues(forgotten.session, minutes), keptMinutes: minutes });
          }}
        />
      )}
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

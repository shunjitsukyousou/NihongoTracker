import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Target, Timer } from 'lucide-react';
import { ToastContainer } from 'react-toastify';
import { getCurrentPlaySessionFn } from '../api/programsApi';
import BreakPanel from '../components/breaks/BreakPanel';
import SmallPlaySession from '../components/smallWindow/SmallPlaySession';
import SmallSession from '../components/smallWindow/SmallSession';
import TargetForm from '../components/target/TargetForm';
import Button from '../components/ui/Button';
import { PageLoader } from '../components/ui/Spinner';
import LocalOwnerGate from '../contexts/LocalOwnerGate';
import { useBreaks } from '../hooks/useBreaks';
import { useProgramStatus } from '../hooks/useProgramStatus';
import { useSessionTarget } from '../hooks/useSessionTarget';
import SmallProblemTimer from '../stem/components/SmallProblemTimer';
import { useSessionTimerStore } from '../store/sessionTimer';
import { useStudyScope } from '../store/studyScope';
import { useUserDataStore } from '../store/userData';
import { isProblemTimer } from '../utils/sessionTimer';
import { numberText } from '../utils/numberText';
import { TARGET_LABELS, type TargetSource } from '../utils/sessionTarget';
import { openInMainWindow } from '../utils/smallWindow';

/** The small window that the desktop app keeps on top. It shows the session that runs now. */
export default function SmallWindowScreen() {
  const user = useUserDataStore((state) => state.user);

  useEffect(() => {
    document.title = 'Timer • NihongoTracker';
    // The main window can select another theme.
    const onStorage = ({ key }: StorageEvent) => {
      if (key === 'theme') window.location.reload();
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  if (!user) return <LocalOwnerGate />;
  return (
    <main className="flex h-dvh flex-col overflow-hidden bg-base-100 p-3">
      <ToastContainer autoClose={2000} position="top-center" />
      <CurrentSession />
    </main>
  );
}

/** A timer of the user comes first, because the user started it. */
function CurrentSession() {
  const { state, ready } = useSessionTimerStore();
  const status = useProgramStatus();
  const breaks = useBreaks({ every: 2000 });
  const { data: played } = useQuery({
    queryKey: ['programs', 'sessions', 'current'],
    queryFn: getCurrentPlaySessionFn,
    enabled: Boolean(status?.tracking) && ready && !state,
    refetchInterval: 1000,
    meta: { silentError: true },
  });

  if (!ready) return <PageLoader />;
  if (breaks?.restingSince) return <BreakPanel since={breaks.restingSince} />;
  if (isProblemTimer(state)) return <SmallProblemTimer timer={state} />;
  if (state) return <SmallSession session={state} />;
  if (played) return <SmallPlaySession session={played} />;
  return <NoSession tracksPrograms={Boolean(status?.tracking)} />;
}

/** A target that the user sets here waits for the next session. */
function NoSession({ tracksPrograms }: { tracksPrograms: boolean }) {
  const hasStem = useStudyScope() !== 'languages';
  const [setsTarget, setSetsTarget] = useState(false);
  const source: TargetSource = {
    session: null,
    amounts: { minutes: 0, ...(tracksPrograms ? { chars: 0 } : {}), ...(hasStem ? { exercises: 0 } : {}) },
  };
  const target = useSessionTarget(source);
  if (setsTarget) return <TargetForm source={source} target={target} onClose={() => setSetsTarget(false)} />;
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3">
      <h1 className="text-sm font-medium">No session</h1>
      <div className="flex flex-wrap justify-center gap-2">
        {hasStem && (
          <Button variant="primary" size="sm" onClick={() => openInMainWindow('/stem/session?start=1')}>
            <Timer className="h-4 w-4" />
            Start timer
          </Button>
        )}
        <Button size="sm" onClick={() => setSetsTarget(true)}>
          <Target className="h-4 w-4" />
          {target ? `${numberText(target.amount)} ${TARGET_LABELS[target.kind].toLowerCase()}` : 'Set a target'}
        </Button>
      </div>
    </div>
  );
}

import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Timer } from 'lucide-react';
import { getCurrentPlaySessionFn } from '../api/programsApi';
import SmallPlaySession from '../components/smallWindow/SmallPlaySession';
import SmallSession from '../components/smallWindow/SmallSession';
import Button from '../components/ui/Button';
import { PageLoader } from '../components/ui/Spinner';
import LocalOwnerGate from '../contexts/LocalOwnerGate';
import { useProgramStatus } from '../hooks/useProgramStatus';
import SmallProblemTimer from '../stem/components/SmallProblemTimer';
import { useSessionTimerStore } from '../store/sessionTimer';
import { useStudyScope } from '../store/studyScope';
import { useUserDataStore } from '../store/userData';
import { isProblemTimer } from '../utils/sessionTimer';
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
      <CurrentSession />
    </main>
  );
}

/** A timer of the user comes first, because the user started it. */
function CurrentSession() {
  const { state, ready } = useSessionTimerStore();
  const scope = useStudyScope();
  const status = useProgramStatus();
  const { data: played } = useQuery({
    queryKey: ['programs', 'sessions', 'current'],
    queryFn: getCurrentPlaySessionFn,
    enabled: Boolean(status?.tracking) && ready && !state,
    refetchInterval: 1000,
    meta: { silentError: true },
  });

  if (!ready) return <PageLoader />;
  if (isProblemTimer(state)) return <SmallProblemTimer timer={state} />;
  if (state) return <SmallSession session={state} />;
  if (played) return <SmallPlaySession session={played} />;
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3">
      <h1 className="text-sm font-medium">No session</h1>
      {scope !== 'languages' && (
        <Button variant="primary" size="sm" onClick={() => openInMainWindow('/stem/session?start=1')}>
          <Timer className="h-4 w-4" />
          Start timer
        </Button>
      )}
    </div>
  );
}

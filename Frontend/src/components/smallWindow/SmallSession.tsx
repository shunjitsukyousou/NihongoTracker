import { NotebookPen, Pause, Play } from 'lucide-react';
import useSessionElapsed from '../../hooks/useSessionElapsed';
import { pauseSessionTimer, resumeSessionTimer } from '../../store/sessionTimer';
import { titleLang } from '../../utils/mediaTitle';
import { sessionTargetSource, type ImmersionSession } from '../../utils/sessionTimer';
import { openInMainWindow } from '../../utils/smallWindow';
import Button from '../ui/Button';
import SmallTimer from './SmallTimer';

/** An immersion session in the small window. */
export default function SmallSession({ session }: { session: ImmersionSession }) {
  const seconds = useSessionElapsed(session);
  const running = Boolean(session.runningSince);
  return (
    <SmallTimer
      title={session.title}
      lang={titleLang(session.media)}
      page="/session"
      seconds={seconds}
      running={running}
      source={sessionTargetSource(session, seconds)}
    >
      <Button size="sm" className="flex-1" onClick={() => (running ? pauseSessionTimer() : resumeSessionTimer())}>
        {running ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
        {running ? 'Pause' : 'Resume'}
      </Button>
      <Button
        variant="primary"
        size="sm"
        className="flex-1"
        onClick={() => {
          pauseSessionTimer();
          openInMainWindow('/session?log=1');
        }}
      >
        <NotebookPen className="h-4 w-4" />
        Log
      </Button>
    </SmallTimer>
  );
}

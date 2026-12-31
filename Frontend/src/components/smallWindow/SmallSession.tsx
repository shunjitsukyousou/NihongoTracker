import { NotebookPen, Pause, Play } from 'lucide-react';
import useSessionElapsed from '../../hooks/useSessionElapsed';
import { pauseSessionTimer, resumeSessionTimer } from '../../store/sessionTimer';
import { titleLang } from '../../utils/mediaTitle';
import { sessionTargetSource, type ImmersionSession } from '../../utils/sessionTimer';
import { openInMainWindow } from '../../utils/smallWindow';
import Button from '../ui/Button';
import SmallBar from './SmallBar';

/** An immersion session in the small window. Nothing else pauses it here, so it keeps its button. */
export default function SmallSession({ session }: { session: ImmersionSession }) {
  const seconds = useSessionElapsed(session);
  const running = Boolean(session.runningSince);
  const label = running ? 'Pause' : 'Resume';
  return (
    <SmallBar
      title={session.title}
      lang={titleLang(session.media)}
      seconds={seconds}
      running={running}
      source={sessionTargetSource(session, seconds)}
    >
      <Button
        size="xs"
        shape="square"
        className="size-7"
        aria-label={label}
        title={label}
        onClick={() => (running ? pauseSessionTimer() : resumeSessionTimer())}
      >
        {running ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
      </Button>
      <Button
        variant="primary"
        size="xs"
        shape="square"
        className="size-7"
        aria-label="Log"
        title="Log"
        onClick={() => {
          pauseSessionTimer();
          openInMainWindow('/session?log=1');
        }}
      >
        <NotebookPen className="h-4 w-4" />
      </Button>
    </SmallBar>
  );
}

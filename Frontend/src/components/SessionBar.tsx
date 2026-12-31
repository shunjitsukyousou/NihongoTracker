import { NotebookPen, Pause, Play } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import Button from './ui/Button';
import useSessionElapsed, { formatSessionTime } from '../hooks/useSessionElapsed';
import {
  pauseSessionTimer,
  resumeSessionTimer,
  useSessionTimerStore,
} from '../store/sessionTimer';
import StemSessionBar from '../stem/components/StemSessionBar';
import { hasAdultCover } from '../utils/adultCover';
import { isProblemTimer, type ImmersionSession } from '../utils/sessionTimer';
import { titleLang } from '../utils/mediaTitle';

/** Above the bottom bar of a narrow screen, and at the bottom of a wide one. */
const PLACE = 'sticky bottom-20 z-30 mx-auto my-2 w-[calc(100%-2rem)] max-w-xl md:bottom-4';

/** Compact controls for the active session on every screen except the timer screen. */
export default function SessionBar() {
  const { pathname } = useLocation();
  const state = useSessionTimerStore((store) => store.state);
  if (isProblemTimer(state)) return <StemSessionBar className={PLACE} />;
  return state && pathname !== '/session' ? <ImmersionBar state={state} /> : null;
}

function ImmersionBar({ state }: { state: ImmersionSession }) {
  const elapsed = useSessionElapsed(state);

  const running = Boolean(state.runningSince);
  const cover = state.media.coverImage || state.media.contentImage;
  const blurred = hasAdultCover(state.media);

  return (
    <div className={`${PLACE} surface-raised flex items-center gap-2 p-2 shadow-lg`}>
      <Link
        to="/session"
        className="flex min-w-0 flex-1 items-center gap-3"
        aria-label="Open session"
      >
        {cover && (
          <img
            src={cover}
            alt=""
            className={`h-10 w-7 shrink-0 rounded-box object-cover ${blurred ? 'blur-xs' : ''}`}
          />
        )}
        <span className="min-w-0">
          <span className="block truncate text-sm font-medium" lang={titleLang(state.media)}>{state.title}</span>
          <span
            className={`block font-mono text-xs tabular-nums ${running ? 'text-success' : 'text-base-content/70'}`}
          >
            {formatSessionTime(elapsed)}
            {running ? '' : ' · Paused'}
          </span>
        </span>
      </Link>
      <Button
        appearance="ghost"
        size="sm"
        shape="square"
        aria-label={running ? 'Pause' : 'Resume'}
        onClick={() => (running ? pauseSessionTimer() : resumeSessionTimer())}
      >
        {running ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5" />}
      </Button>
      <Link
        to="/session?log=1"
        className="btn btn-primary btn-sm btn-square"
        aria-label="Log session"
      >
        <NotebookPen className="h-5 w-5" />
      </Link>
    </div>
  );
}

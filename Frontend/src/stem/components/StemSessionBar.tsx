import { Check, Pause, Play, Square, X } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { BTN } from '../../components/ui/buttons';
import Button from '../../components/ui/Button';
import { formatSessionTime } from '../../hooks/useSessionElapsed';
import useNow from '../../hooks/useNow';
import { useProblemTimer } from '../../store/sessionTimer';
import { isForgotten, problemName, readTimer, type ProblemTimer } from '../problemTimer';
import { pressTimer } from '../timerActions';

/** The problem timer on every page except its own. */
export default function StemSessionBar({ className }: { className: string }) {
  const { pathname } = useLocation();
  const timer = useProblemTimer();
  return timer && pathname !== '/stem/session' ? <Bar timer={timer} className={className} /> : null;
}

function Bar({ timer, className }: { timer: ProblemTimer; className: string }) {
  const { pathname, search } = useLocation();
  const now = useNow(true, timer);
  const view = readTimer(timer, now);
  const { isPaused, isReading } = view;
  const from = { nativeFrom: `${pathname}${search}` };
  return (
    <section className={`${className} surface-raised flex items-center gap-2 p-2 shadow-lg`} aria-label="Problem timer">
      <Link to="/stem/session" state={from} className="min-w-0 flex-1 px-1" aria-label="Open problem timer">
        <span className="block truncate text-sm font-medium">{isReading ? 'Reading' : problemName(timer, view.number)}</span>
        <span className={isPaused ? 'block truncate text-xs text-base-content/70' : 'block truncate text-xs text-success'}>
          <span className="font-mono tabular-nums">{formatSessionTime(Math.floor(view.shownMs / 1000))}</span>
          {isPaused && ' · Paused'}
        </span>
      </Link>
      {isForgotten(view, now) ? (
        <Link to="/stem/session" state={from} className={BTN.actionPrimary}>
          Still running?
        </Link>
      ) : isPaused ? (
        <>
          <Button size="sm" onClick={() => void pressTimer('resume')}>
            <Play className="h-4 w-4" />
            Resume
          </Button>
          <Link to="/stem/session?log=1" state={from} className={BTN.actionPrimary}>
            <Square className="h-4 w-4" />
            Stop
          </Link>
        </>
      ) : (
        <>
          {isReading ? (
            <Button variant="primary" size="sm" onClick={() => void pressTimer('problem')}>
              Start problem
            </Button>
          ) : (
            <>
              <Button variant="error" size="sm" shape="square" aria-label="Wrong" onClick={() => void pressTimer('wrong')}>
                <X className="h-5 w-5" />
              </Button>
              <Button variant="success" size="sm" shape="square" aria-label="Right" onClick={() => void pressTimer('right')}>
                <Check className="h-5 w-5" />
              </Button>
            </>
          )}
          <Button appearance="ghost" size="sm" shape="square" aria-label="Pause" onClick={() => void pressTimer('pause')}>
            <Pause className="h-5 w-5" />
          </Button>
        </>
      )}
    </section>
  );
}

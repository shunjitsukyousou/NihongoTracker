import { BookOpen, Check, Pause, Play, RotateCcw, Square, X } from 'lucide-react';
import SmallTimer from '../../components/smallWindow/SmallTimer';
import Button from '../../components/ui/Button';
import { useKeys } from '../../hooks/useKeys';
import useNow from '../../hooks/useNow';
import { formatSessionTime } from '../../hooks/useSessionElapsed';
import { changeStemTimer } from '../../store/sessionTimer';
import { openInMainWindow } from '../../utils/smallWindow';
import { canUndo, isForgotten, problemName, readTimer, targetSource, undoPress, type ProblemTimer } from '../problemTimer';
import { pressTimer } from '../timerActions';

const PAGE = '/stem/session';

/** The problem timer in the small window. */
export default function SmallProblemTimer({ timer }: { timer: ProblemTimer }) {
  const now = useNow(true, timer);
  const view = readTimer(timer, now);
  const { isPaused, isReading, problems } = view;
  const undo = () => changeStemTimer(undoPress);
  const pause = () => pressTimer(isPaused ? 'resume' : 'pause');
  const read = () => pressTimer(isReading ? 'problem' : 'reading');
  const stop = () => {
    pressTimer('pause');
    openInMainWindow(`${PAGE}?log=1`);
  };
  useKeys([
    { key: 'r', name: 'Right', run: () => pressTimer('right') },
    { key: 'w', name: 'Wrong', run: () => pressTimer('wrong') },
    { key: 'd', name: 'Reading', run: read },
    { key: ' ', name: 'Pause or resume', run: pause },
    { key: 'z', name: 'Undo', run: undo },
  ]);

  const right = problems.filter(({ result }) => result === 'right').length;
  return (
    <SmallTimer
      title={isReading ? 'Reading' : problemName(timer, view.number)}
      page={PAGE}
      seconds={Math.floor(view.shownMs / 1000)}
      running={!isPaused}
      source={targetSource(timer, view)}
      detail={
        <>
          Session {formatSessionTime(Math.floor(view.totalMs / 1000))}
          {problems.length > 0 && ` · ${right} of ${problems.length} right`}
        </>
      }
    >
      {isForgotten(view, now) ? (
        <Button variant="primary" size="sm" className="flex-1" onClick={() => openInMainWindow(PAGE)}>
          Still running?
        </Button>
      ) : isReading ? (
        <Button variant="primary" size="sm" className="flex-1" onClick={read}>
          Start problem
        </Button>
      ) : (
        <>
          <Button variant="error" size="sm" className="min-w-0 flex-1 px-0" aria-label="Wrong" title="Wrong (W)" onClick={() => pressTimer('wrong')}>
            <X className="h-5 w-5" />
          </Button>
          <Button variant="success" size="sm" className="min-w-0 flex-1 px-0" aria-label="Right" title="Right (R)" onClick={() => pressTimer('right')}>
            <Check className="h-5 w-5" />
          </Button>
          <Button size="sm" shape="square" aria-label="Reading" title="Reading (D)" onClick={read}>
            <BookOpen className="h-4 w-4" />
          </Button>
        </>
      )}
      <Button size="sm" shape="square" aria-label="Undo" title="Undo (Z)" disabled={!canUndo(timer)} onClick={undo}>
        <RotateCcw className="h-4 w-4" />
      </Button>
      <Button size="sm" shape="square" aria-label={isPaused ? 'Resume' : 'Pause'} title={isPaused ? 'Resume (Space)' : 'Pause (Space)'} onClick={pause}>
        {isPaused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
      </Button>
      <Button size="sm" shape="square" aria-label="Stop and log" title="Stop and log" onClick={stop}>
        <Square className="h-4 w-4" />
      </Button>
    </SmallTimer>
  );
}

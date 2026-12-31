import { useRef, type ReactNode } from 'react';
import { useBreaks } from '../../hooks/useBreaks';
import { formatSessionTime } from '../../hooks/useSessionElapsed';
import { useSessionTarget } from '../../hooks/useSessionTarget';
import { useSmallWindowSize } from '../../hooks/useSmallWindowSize';
import { reachedAmount, targetText, type SessionTarget, type TargetSource } from '../../utils/sessionTarget';
import BreakOffer from '../breaks/BreakOffer';

const TIME = 'font-mono text-xl leading-none font-bold tabular-nums';
/** A mouse that moves more pixels than this drags. */
const CLICK_DISTANCE = 4;

interface BarLayoutProps {
  /** The name of the region. */
  label: string;
  title: string;
  lang?: string;
  seconds: number;
  running: boolean;
  /** Makes the time a button. */
  onReset?: () => void;
  /** A number beside the title. */
  aside?: ReactNode;
  /** The buttons. */
  children: ReactNode;
}

/** One line with a dot, a time, a title, and buttons. It covers little of a game. */
export function BarLayout({ label, title, lang, seconds, running, onReset, aside, children }: BarLayoutProps) {
  return (
    <section className="flex min-h-0 flex-1 items-center gap-2 px-2" aria-label={label}>
      <span className={`size-2 shrink-0 rounded-full ${running ? 'bg-success' : 'bg-warning'}`}>
        {!running && <span className="sr-only">Paused</span>}
      </span>
      {onReset ? <TimeButton seconds={seconds} onPress={onReset} /> : <p className={TIME}>{formatSessionTime(seconds)}</p>}
      <h1 className="min-w-0 flex-1 truncate text-xs text-base-content/70" lang={lang}>
        {title}
      </h1>
      {aside}
      <div className="flex shrink-0 items-center gap-1">{children}</div>
    </section>
  );
}

/** The user can try to drag the window at the time, and this is no press. */
function TimeButton({ seconds, onPress }: { seconds: number; onPress: () => void }) {
  const start = useRef<{ x: number; y: number } | null>(null);
  return (
    <button
      type="button"
      className={`${TIME} cursor-pointer hover:text-primary`}
      title="Reset the time"
      onPointerDown={({ clientX, clientY }) => {
        start.current = { x: clientX, y: clientY };
      }}
      onClick={({ clientX, clientY, detail }) => {
        const from = start.current;
        // A press of a key has no place.
        const isDrag = detail > 0 && from && Math.hypot(clientX - from.x, clientY - from.y) > CLICK_DISTANCE;
        if (!isDrag) onPress();
      }}
    >
      {formatSessionTime(seconds)}
    </button>
  );
}

interface SmallBarProps extends Omit<BarLayoutProps, 'label'> {
  /** Shows in place of the line. */
  question?: ReactNode;
  /** The session with the numbers that its target can use. */
  source: TargetSource;
}

/** A session in the small window. A break that is due adds a line, and a target fills the lower edge. */
export default function SmallBar({ source, question, ...bar }: SmallBarProps) {
  const target = useSessionTarget(source);
  const breaks = useBreaks({ every: 2000 });
  const isDue = Boolean(breaks?.isDue);
  useSmallWindowSize(isDue ? 'offer' : 'bar');
  return (
    <>
      {question || <BarLayout label="Timer" {...bar} />}
      {breaks && isDue && (
        <div className="px-2 pb-2">
          <BreakOffer breaks={breaks} />
        </div>
      )}
      {target && <TargetLine target={target} source={source} />}
    </>
  );
}

function TargetLine({ target, source }: { target: SessionTarget; source: TargetSource }) {
  const reached = reachedAmount(target, source);
  const color = reached >= target.amount ? 'progress-success' : 'progress-primary';
  return (
    <progress
      className={`progress ${color} absolute inset-x-0 bottom-0 h-0.5 rounded-none`}
      aria-label="Target"
      aria-valuetext={targetText(target, reached)}
      value={Math.min(reached, target.amount)}
      max={target.amount}
    />
  );
}

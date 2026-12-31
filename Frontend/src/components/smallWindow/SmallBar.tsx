import type { ReactNode } from 'react';
import { useBreaks } from '../../hooks/useBreaks';
import { formatSessionTime } from '../../hooks/useSessionElapsed';
import { useSessionTarget } from '../../hooks/useSessionTarget';
import { useSmallWindowSize } from '../../hooks/useSmallWindowSize';
import { reachedAmount, targetText, type SessionTarget, type TargetSource } from '../../utils/sessionTarget';
import BreakOffer from '../breaks/BreakOffer';

interface BarLayoutProps {
  /** The name of the region. */
  label: string;
  title: string;
  lang?: string;
  seconds: number;
  running: boolean;
  /** A number beside the title. */
  aside?: ReactNode;
  /** The buttons. */
  children: ReactNode;
}

/** One line with a dot, a time, a title, and buttons. It covers little of a game. */
export function BarLayout({ label, title, lang, seconds, running, aside, children }: BarLayoutProps) {
  return (
    <section className="flex min-h-0 flex-1 items-center gap-2 px-2" aria-label={label}>
      <span className={`size-2 shrink-0 rounded-full ${running ? 'bg-success' : 'bg-warning'}`}>
        {!running && <span className="sr-only">Paused</span>}
      </span>
      <p className="font-mono text-xl leading-none font-bold tabular-nums">{formatSessionTime(seconds)}</p>
      <h1 className="min-w-0 flex-1 truncate text-xs text-base-content/70" lang={lang}>
        {title}
      </h1>
      {aside}
      <div className="flex shrink-0 items-center gap-1">{children}</div>
    </section>
  );
}

interface SmallBarProps extends Omit<BarLayoutProps, 'label'> {
  /** The session with the numbers that its target can use. */
  source: TargetSource;
}

/** A session in the small window. A break that is due adds a line, and a target fills the lower edge. */
export default function SmallBar({ source, ...bar }: SmallBarProps) {
  const target = useSessionTarget(source);
  const breaks = useBreaks({ every: 2000 });
  const isDue = Boolean(breaks?.isDue);
  useSmallWindowSize(isDue ? 'offer' : 'bar');
  return (
    <>
      <BarLayout label="Timer" {...bar} />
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

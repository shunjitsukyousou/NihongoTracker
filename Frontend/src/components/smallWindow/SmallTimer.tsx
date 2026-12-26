import { useState, type ReactNode } from 'react';
import { AppWindow, Target } from 'lucide-react';
import { formatSessionTime } from '../../hooks/useSessionElapsed';
import { useBreaks } from '../../hooks/useBreaks';
import { useSessionTarget } from '../../hooks/useSessionTarget';
import type { TargetSource } from '../../utils/sessionTarget';
import { openInMainWindow } from '../../utils/smallWindow';
import BreakOffer from '../breaks/BreakOffer';
import TargetBar from '../target/TargetBar';
import TargetForm from '../target/TargetForm';
import Button from '../ui/Button';

interface SmallTimerProps {
  title: string;
  lang?: string;
  /** The page that the button of the title opens in the main window. */
  page: string;
  seconds: number;
  running: boolean;
  /** A line below the time. */
  detail?: ReactNode;
  /** More numbers beside the time. */
  aside?: ReactNode;
  /** More buttons beside the title. */
  tools?: ReactNode;
  /** The session with the numbers that its target can use. */
  source: TargetSource;
  children: ReactNode;
}

/** The layout of a session in the small window: its title, its time, and its buttons. */
export default function SmallTimer({ title, lang, page, seconds, running, detail, aside, tools, source, children }: SmallTimerProps) {
  const target = useSessionTarget(source);
  const breaks = useBreaks({ every: 2000 });
  const [setsTarget, setSetsTarget] = useState(false);
  if (setsTarget) return <TargetForm source={source} target={target} onClose={() => setSetsTarget(false)} />;
  return (
    <section className="flex min-h-0 flex-1 flex-col gap-2" aria-label="Timer">
      <div className="flex items-center gap-2">
        <h1 className="min-w-0 flex-1 truncate text-sm font-medium" lang={lang} title={title}>
          {title}
        </h1>
        {tools}
        <Button
          appearance="ghost"
          size="xs"
          shape="square"
          aria-label={target ? 'Change the target' : 'Set a target'}
          title={target ? 'Change the target' : 'Set a target'}
          onClick={() => setSetsTarget(true)}
        >
          <Target className="h-4 w-4" />
        </Button>
        <Button
          appearance="ghost"
          size="xs"
          shape="square"
          aria-label="Open in the app"
          title="Open in the app"
          onClick={() => openInMainWindow(page)}
        >
          <AppWindow className="h-4 w-4" />
        </Button>
      </div>
      <div className="flex min-h-0 flex-1 flex-col justify-center">
        <div className="flex items-end justify-between gap-2">
          <p className={`font-mono text-4xl leading-none font-bold tabular-nums ${running ? '' : 'text-base-content/70'}`}>
            {formatSessionTime(seconds)}
          </p>
          {aside}
        </div>
        <p className="mt-1 truncate text-xs text-base-content/70 tabular-nums">
          {!running && (detail ? 'Paused · ' : 'Paused')}
          {detail}
        </p>
      </div>
      {/* The window has place for one of them. */}
      {breaks?.isDue ? <BreakOffer breaks={breaks} /> : target && <TargetBar target={target} source={source} />}
      <div className="flex items-center gap-2">{children}</div>
    </section>
  );
}

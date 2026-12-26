import type { ReactNode } from 'react';
import { AppWindow } from 'lucide-react';
import { formatSessionTime } from '../../hooks/useSessionElapsed';
import { openInMainWindow } from '../../utils/smallWindow';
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
  children: ReactNode;
}

/** The layout of a session in the small window: its title, its time, and its buttons. */
export default function SmallTimer({ title, lang, page, seconds, running, detail, children }: SmallTimerProps) {
  return (
    <section className="flex min-h-0 flex-1 flex-col gap-2" aria-label="Timer">
      <div className="flex items-center gap-2">
        <h1 className="min-w-0 flex-1 truncate text-sm font-medium" lang={lang} title={title}>
          {title}
        </h1>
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
        <p className={`font-mono text-4xl leading-none font-bold tabular-nums ${running ? '' : 'text-base-content/70'}`}>
          {formatSessionTime(seconds)}
        </p>
        <p className="mt-1 truncate text-xs text-base-content/70 tabular-nums">
          {!running && (detail ? 'Paused · ' : 'Paused')}
          {detail}
        </p>
      </div>
      <div className="flex items-center gap-2">{children}</div>
    </section>
  );
}

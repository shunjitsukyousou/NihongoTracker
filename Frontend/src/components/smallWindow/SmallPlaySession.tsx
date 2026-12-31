import { NotebookPen } from 'lucide-react';
import type { ICurrentPlaySession } from '../../api/programsApi';
import { useShowsSpeed } from '../../hooks/useShowsSpeed';
import { titleLang } from '../../utils/mediaTitle';
import { numberText } from '../../utils/numberText';
import { paceText } from '../../utils/pace';
import { playTargetSource } from '../../utils/playTime';
import { LOG_SESSION, openInMainWindow } from '../../utils/smallWindow';
import Button from '../ui/Button';
import SmallBar from './SmallBar';

/**
 * The time of a tracked program in the small window. It runs only while the program has the focus. The owner
 * wants no button here except Log.
 */
export default function SmallPlaySession({ session }: { session: ICurrentPlaySession }) {
  const { media, speed } = session;
  const hasSpeed = useShowsSpeed();
  return (
    <SmallBar
      title={media.title.contentTitleNative}
      lang={titleLang(media)}
      seconds={session.seconds}
      running={session.counts}
      source={playTargetSource(session)}
      aside={hasSpeed && speed !== null && <ReadingSpeed speed={speed} usual={session.usualSpeed} />}
    >
      <Button
        variant="primary"
        size="xs"
        shape="square"
        className="size-7"
        aria-label="Log"
        title="Log"
        // Without time to log, Home shows what waits.
        onClick={() => openInMainWindow(session._id ? `/?${LOG_SESSION}=${encodeURIComponent(session._id)}` : '/')}
      >
        <NotebookPen className="h-4 w-4" />
      </Button>
    </SmallBar>
  );
}

/** The speed of the last 15 minutes. Its hint compares it with the usual one. */
function ReadingSpeed({ speed, usual }: { speed: number; usual: ICurrentPlaySession['usualSpeed'] }) {
  const text = `${numberText(speed)} characters per hour`;
  const hint = usual && speed > 0 ? `${text}, ${paceText(speed, usual.speed).toLowerCase()}` : text;
  return (
    <p className="shrink-0 text-xs tabular-nums" title={hint}>
      {numberText(speed)}/h
    </p>
  );
}

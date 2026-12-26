import { useState } from 'react';
import { Gauge, NotebookPen } from 'lucide-react';
import { CUSTOM_PROGRAM, type ICurrentPlaySession } from '../../api/programsApi';
import { titleLang } from '../../utils/mediaTitle';
import { numberText } from '../../utils/numberText';
import { plural } from '../../utils/plural';
import { LOG_SESSION, openInMainWindow, saveShowsSpeed, showsSpeed } from '../../utils/smallWindow';
import Button from '../ui/Button';
import SmallTimer from './SmallTimer';

/** The time of a tracked program in the small window. It runs only while the program has the focus. */
export default function SmallPlaySession({ session }: { session: ICurrentPlaySession }) {
  const { characters, media, speed } = session;
  const [hasSpeed, setHasSpeed] = useState(showsSpeed);
  const label = hasSpeed ? 'Hide the reading speed' : 'Show the reading speed';
  return (
    <SmallTimer
      title={media.title.contentTitleNative}
      lang={titleLang(media)}
      page={session.type === CUSTOM_PROGRAM ? '/programs' : `/${session.type}/${session.mediaId}`}
      seconds={session.seconds}
      running={session.counts}
      source={{ session: `play:${session._id}`, amounts: { minutes: session.seconds / 60, chars: characters ?? 0 } }}
      detail={hasSpeed && characters ? `${numberText(characters)} ${plural(characters, 'character', 'characters')}` : null}
      aside={hasSpeed && speed !== null && <ReadingSpeed speed={speed} />}
      tools={
        <Button
          appearance="ghost"
          size="xs"
          shape="square"
          className={hasSpeed ? 'text-primary' : ''}
          aria-label={label}
          title={label}
          onClick={() => {
            saveShowsSpeed(!hasSpeed);
            setHasSpeed(!hasSpeed);
          }}
        >
          <Gauge className="h-4 w-4" />
        </Button>
      }
    >
      <Button
        variant="primary"
        size="sm"
        className="flex-1"
        onClick={() => openInMainWindow(`/?${LOG_SESSION}=${encodeURIComponent(session._id)}`)}
      >
        <NotebookPen className="h-4 w-4" />
        Log
      </Button>
    </SmallTimer>
  );
}

function ReadingSpeed({ speed }: { speed: number }) {
  return (
    <p className="text-right text-xs text-base-content/70" title="Your speed in the last 15 minutes">
      <span className="block text-lg leading-none font-semibold text-base-content tabular-nums">{numberText(speed)}</span>
      chars/hour
    </p>
  );
}

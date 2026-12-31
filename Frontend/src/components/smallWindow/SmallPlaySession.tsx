import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { NotebookPen } from 'lucide-react';
import { toast } from 'react-toastify';
import { discardPlaySessionFn, type ICurrentPlaySession } from '../../api/programsApi';
import { useShowsSpeed } from '../../hooks/useShowsSpeed';
import { getApiErrorMessage } from '../../utils/apiError';
import { titleLang } from '../../utils/mediaTitle';
import { numberText } from '../../utils/numberText';
import { paceText } from '../../utils/pace';
import { playTargetSource } from '../../utils/playTime';
import { parseTarget, savedTarget, saveTarget } from '../../utils/sessionTarget';
import { LOG_SESSION, openInMainWindow } from '../../utils/smallWindow';
import Button from '../ui/Button';
import ResetQuestion from './ResetQuestion';
import SmallBar from './SmallBar';

/**
 * The time of a tracked program in the small window. It runs only while the program has the focus. The owner
 * wants no button here except Log. A press on the time resets it, with its characters, after a question.
 */
export default function SmallPlaySession({ session }: { session: ICurrentPlaySession }) {
  const { media, speed } = session;
  const id = session._id;
  const hasSpeed = useShowsSpeed();
  const queryClient = useQueryClient();
  /** The session in the question. A log can end it before the answer. */
  const [asked, setAsked] = useState<string | null>(null);
  const reset = useMutation({
    mutationFn: discardPlaySessionFn,
    onSuccess: async (_, old) => {
      await queryClient.invalidateQueries({ queryKey: ['programs', 'sessions'] });
      // The target waits for the new time, after the bar forgot the old session.
      const target = parseTarget(savedTarget());
      if (target?.session === `play:${old}`) saveTarget({ ...target, session: null });
    },
    onError: (error) => toast.error(getApiErrorMessage(error)),
    onSettled: () => setAsked(null),
  });
  return (
    <SmallBar
      title={media.title.contentTitleNative}
      lang={titleLang(media)}
      seconds={session.seconds}
      running={session.counts}
      onReset={id ? () => setAsked(id) : undefined}
      question={
        id && asked === id && (
          <ResetQuestion
            seconds={session.seconds}
            loading={reset.isPending}
            onReset={() => reset.mutate(id)}
            onCancel={() => setAsked(null)}
          />
        )
      }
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
        onClick={() => openInMainWindow(id ? `/?${LOG_SESSION}=${encodeURIComponent(id)}` : '/')}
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

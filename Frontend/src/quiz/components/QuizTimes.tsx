import { useMutation, useQueryClient } from '@tanstack/react-query';
import { MessageCircleQuestionMark, NotebookPen, Trash2 } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import { markQuizTimeFn, quizKeys, type QuizTime } from '../../api/quizApi';
import Button from '../../components/ui/Button';
import { useOpenLog } from '../../hooks/useLogStart';
import { useToday } from '../../hooks/useToday';
import { useStemTopics } from '../../stem/queries';
import { getApiErrorMessage } from '../../utils/apiError';
import { confirmDialog } from '../../utils/confirmDialog';
import { languageName } from '../../utils/immersionLanguages';
import { logStartState, quizStart } from '../../utils/logStart';
import { formatPlayTime } from '../../utils/playTime';
import { plural } from '../../utils/plural';
import { isLanguageChannel } from '../../utils/quizChannel';
import { quizLang } from '../language';
import { quizNames } from '../../utils/timeToLog';

/** The time of the quizzes that no log has yet, for each day and channel. */
export default function QuizTimes({ times }: { times: QuizTime[] }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const openLog = useOpenLog();
  const { today } = useToday();
  const { tree } = useStemTopics(times.some(({ channel }) => !isLanguageChannel(channel)));

  const skip = useMutation({
    mutationFn: markQuizTimeFn,
    onSettled: () => queryClient.invalidateQueries({ queryKey: quizKeys.time }),
    onError: (error) => toast.error(getApiErrorMessage(error)),
  });
  const confirmSkip = async ({ seconds, reports }: QuizTime) => {
    const message = `Skip ${formatPlayTime(seconds)} of quizzes without a log? The reports stay.`;
    if (await confirmDialog(message, { destructive: true, confirmLabel: 'Skip' })) skip.mutate(reports);
  };
  const log = (time: QuizTime) => {
    const start = quizStart(time, today);
    if (isLanguageChannel(time.channel)) void openLog(start);
    else void navigate('/stem/log', { state: logStartState(start) });
  };

  return times.map((time) => {
    const { channel, day, reports, seconds } = time;
    const name = isLanguageChannel(channel) ? languageName(channel) : (tree.get(channel)?.name ?? 'STEM');
    return (
      <section
        key={`${day} ${channel}`}
        className="surface flex min-w-0 items-center gap-3 px-4 py-3"
        aria-label={`Quiz time in ${name}${day === today ? '' : ` on ${day}`}`}
      >
        <MessageCircleQuestionMark className="size-6 shrink-0 text-primary" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <Link to={`/quiz?channel=${channel}&tab=reports`} className="link-hover block truncate font-medium" title={quizNames(time)}>
            {name}: <span lang={quizLang(quizNames(time), isLanguageChannel(channel) ? channel : 'stem')}>{quizNames(time)}</span>
          </Link>
          <p className="text-xs text-base-content/70">
            {formatPlayTime(seconds)} in {reports.length} {plural(reports.length, 'quiz', 'quizzes')}, not logged
            {day !== today && ` · ${day}`}
          </p>
        </div>
        <Button size="sm" appearance="ghost" shape="square" aria-label="Skip" title="Skip" disabled={skip.isPending} onClick={() => void confirmSkip(time)}>
          <Trash2 className="size-4" />
        </Button>
        <Button size="sm" variant="primary" onClick={() => log(time)}>
          <NotebookPen className="size-4" />
          Log
        </Button>
      </section>
    );
  });
}

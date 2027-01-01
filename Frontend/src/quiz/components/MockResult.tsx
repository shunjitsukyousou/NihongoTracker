import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Flag, Play } from 'lucide-react';
import { toast } from 'react-toastify';
import { countAsRightFn, getQuizPapersFn, quizKeys, setQuizProblemFn, type QuizAnswer, type QuizReport } from '../../api/quizApi';
import { StatsFacts } from '../../components/stats/StatsParts';
import Button from '../../components/ui/Button';
import { useDateFormatting } from '../../hooks/useDateFormatting';
import { formatSessionTime } from '../../hooks/useSessionElapsed';
import { getApiErrorMessage } from '../../utils/apiError';
import type { QuizChannel } from '../channels';
import type { DeckIndex } from '../deckTree';
import { passageOf } from '../generators';
import { quizLang } from '../language';
import { mockQuestions, mockScore, mockTopics } from '../mock';
import { useAskProblem } from '../problemContext';
import { topicTitle } from '../mockPaper';
import { refreshResults } from '../refresh';
import { isOpen, questionsOf } from '../papers';
import CardContent from './CardContent';
import CardText from './CardText';
import LessonButton from './LessonButton';
import { SharedText, TypeButtons } from './PaperQuestions';

interface MockResultProps {
  report: QuizReport;
  channel: QuizChannel;
  index: DeckIndex;
  onPractice: (name: string) => void;
  onBack: () => void;
}

const stateOf = ({ right, tries, problem }: QuizAnswer) =>
  problem !== undefined ? 'not counted' : right ? 'right' : tries ? 'missed' : 'no answer';

const TONE = { right: 'btn-success btn-soft', missed: 'btn-error btn-soft', 'not counted': 'btn-warning btn-soft', 'no answer': '' } as const;

export default function MockResult({ report, channel, index, onPractice, onBack }: MockResultProps) {
  const queryClient = useQueryClient();
  const askProblem = useAskProblem();
  const { formatDateTime } = useDateFormatting();
  const [isAll, setIsAll] = useState(false);
  const { points, maxPoints, right, total, seconds } = mockScore(report);
  const questions = mockQuestions(report);
  const shown = isAll ? questions : questions.filter((question) => !question.right);
  const { data: papers } = useQuery({
    queryKey: quizKeys.papers(channel.id),
    queryFn: () => getQuizPapersFn(channel.id),
    enabled: report.paper !== undefined,
  });
  const paper = papers?.filter(isOpen).find(({ _id }) => _id === report.paper);
  const paperQuestions = paper ? questionsOf(paper) : [];
  const inPaper = ({ place = 0 }: QuizAnswer) => paperQuestions[place - 1];
  const topicOf = (question: QuizAnswer) => (report.paper ? inPaper(question)?.topic || 'Other' : topicTitle(index, channel.id, question.deckId));
  const lang = (text: string) => quizLang(text, channel.rule);
  const correct = useMutation({
    mutationFn: (question: QuizAnswer) => countAsRightFn(report._id, [report.answers.indexOf(question)]),
    onError: (error) => toast.error(getApiErrorMessage(error)),
    onSettled: () => refreshResults(queryClient),
  });
  const reportProblem = useMutation({
    mutationFn: ({ question, text }: { question: QuizAnswer; text: string }) =>
      setQuizProblemFn(report._id, { place: report.answers.indexOf(question), text }),
    onError: (error) => toast.error(getApiErrorMessage(error)),
    onSettled: () => refreshResults(queryClient),
  });
  const openQuestion = (place: number) => {
    setIsAll(true);
    // The list can show this question only after the render.
    window.setTimeout(() => document.getElementById(`mock-${place}`)?.scrollIntoView({ block: 'start' }));
  };

  return (
    <section aria-label="Result" className="min-h-0 flex-1 space-y-6 overflow-y-auto p-4">
      <div className="flex flex-wrap items-center gap-3">
        <Button size="sm" appearance="ghost" onClick={onBack}>
          <ArrowLeft className="h-4 w-4" />
          All exams
        </Button>
        {report.paper && <h2 className="text-lg font-semibold" lang={lang(report.title)}>{report.title}</h2>}
        <p className="text-base-content/70">{formatDateTime(report.endedAt)}</p>
      </div>
      <div className="max-w-2xl">
        <StatsFacts
          facts={[
            { label: 'Points', value: `${points} / ${maxPoints}` },
            { label: 'Right', value: `${right} / ${total}` },
            { label: 'No answer', value: `${report.blanks?.length ?? 0}` },
            { label: 'Time', value: `${formatSessionTime(seconds)} / ${formatSessionTime((report.minutes ?? 0) * 60)}` },
          ]}
        />
      </div>
      <div className="max-w-2xl overflow-x-auto">
        <table className="table table-sm">
          <thead>
            <tr>
              <th>Topic</th>
              <th className="text-right">Right</th>
              <th className="text-right">Points lost</th>
            </tr>
          </thead>
          <tbody className="tabular-nums">
            {mockTopics(report, topicOf).map((topic) => (
              <tr key={topic.title}>
                <td lang={lang(topic.title)}>{topic.title}</td>
                <td className="text-right">{topic.right} / {topic.total}</td>
                <td className="text-right">{topic.lost}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <nav aria-label="Questions" className="flex max-w-3xl flex-wrap gap-1">
        {questions.map((question) => (
          <button
            key={question.place}
            type="button"
            aria-label={`Question ${question.place}, ${stateOf(question)}`}
            className={`btn btn-sm w-11 gap-0.5 px-1 tabular-nums ${TONE[stateOf(question)]}`}
            onClick={() => openQuestion(question.place!)}
          >
            {question.place}
            {question.flagged && <Flag className="h-3 w-3 shrink-0 fill-current text-warning" aria-hidden="true" />}
          </button>
        ))}
      </nav>
      <div>
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-lg font-semibold">{isAll ? 'All questions' : 'Not right'}</h2>
          <Button size="sm" onClick={() => setIsAll(!isAll)}>
            {isAll ? 'Show only the ones that are not right' : 'Show all'}
          </Button>
        </div>
        <ul className="max-w-3xl divide-y divide-base-content/10">
          {shown.map((question) => {
            const deck = index.byId.get(question.deckId)?.deck;
            const real = inPaper(question);
            const title = deck?.title ?? real?.type;
            const passage = real?.sharedText ?? passageOf(question.deckId, question.variant);
            return (
              <li key={question.place} id={`mock-${question.place}`} className="space-y-2 py-4">
                <p className="flex flex-wrap gap-x-4 text-sm text-base-content/70 tabular-nums">
                  <span className="font-semibold">{question.place}</span>
                  {title && <span lang={lang(title)}>{title}</span>}
                  <span>{question.points} points</span>
                  <span>{formatSessionTime(Math.round(question.seconds))}</span>
                </p>
                {passage && <SharedText text={passage} lang={lang(passage)} />}
                <CardContent text={question.question} deckId={question.deckId} lang={lang(question.question)} className="text-lg whitespace-pre-wrap" />
                <p>
                  <span className="text-success" lang={lang(question.answer)}><CardText text={question.answer} /></span>
                  {!question.right && (
                    <span className="ml-4 text-error">
                      {question.typed ? <>You answered <CardText text={question.typed} /></> : 'No answer'}
                    </span>
                  )}
                </p>
                {question.note && (
                  <CardContent isSmall text={question.note} deckId={question.deckId} lang={lang(question.note)} className="text-sm whitespace-pre-line text-base-content/70" />
                )}
                {real?.note && <p className="text-sm text-warning" lang={lang(real.note)}><CardText text={real.note} /></p>}
                {question.problem !== undefined && <span className="badge badge-warning badge-sm">Not counted</span>}
                {!question.right && question.problem === undefined && (
                  <div className="flex flex-wrap gap-2">
                    {deck && (
                      <Button size="sm" onClick={() => onPractice(deck.name)}>
                        <Play className="h-4 w-4" />
                        Practice this
                      </Button>
                    )}
                    <LessonButton deckId={question.deckId} />
                    {real && <TypeButtons lesson={real.lesson} index={index} onPractice={onPractice} />}
                    {question.tries > 0 && (
                      <Button size="sm" appearance="ghost" disabled={correct.isPending} onClick={() => correct.mutate(question)}>
                        Count as right
                      </Button>
                    )}
                    {question.tries > 0 && (
                      <Button
                        size="sm"
                        appearance="ghost"
                        disabled={reportProblem.isPending}
                        onClick={() => askProblem((text) => reportProblem.mutate({ question, text }))}
                      >
                        Wrong question
                      </Button>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}

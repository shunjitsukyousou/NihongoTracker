import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Pencil } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getQuizReviewsFn, quizKeys, type QuizReview } from '../../api/quizApi';
import Button from '../../components/ui/Button';
import { BTN } from '../../components/ui/buttons';
import { dayText } from '../../utils/period';
import { plural } from '../../utils/plural';
import { useQuizChannels, useQuizDecks } from '../channels';
import { buildDeckIndex } from '../deckTree';
import { generatedDecks } from '../generators';
import { EXAM_CHANNELS, examQuizzes } from '../mockPaper';
import { nextMock, nextNew, partsOf, planStatus, type PlanPart } from '../plan';
import { useExamPlan } from '../useExamPlan';
import PlanModal from './PlanModal';

const NAMES: Record<PlanPart, string> = { new: 'New quizzes', review: 'Reviews', exam: 'Mock exams' };

/** Such as 11.3, and 12 for 12.0. */
const rate = (amount: number) => `${Math.round(amount * 10) / 10}`;

const NO_REVIEWS: QuizReview[] = [];

/** The plan until the exam: its parts, what is left, and the next step. */
export default function PlanCard() {
  const { answer, today } = useExamPlan();
  const { data: decks } = useQuizDecks();
  const { languages, stem } = useQuizChannels(decks ?? []);
  const { data: reviews = NO_REVIEWS } = useQuery({ queryKey: quizKeys.reviews, queryFn: getQuizReviewsFn });
  const [isEditing, setIsEditing] = useState(false);
  const quizzes = useMemo(
    () => new Map(EXAM_CHANNELS.map((channel) => [channel, examQuizzes(channel, buildDeckIndex(generatedDecks(channel, [])))])),
    [],
  );
  const plan = answer?.plan;
  if (!plan) return null;
  // A subject counts only with its channel, such as Chinese after the owner chose the language.
  const subjects = [...stem, ...languages].filter(({ id }) => quizzes.has(id)).map((channel) => ({ ...channel, quizzes: quizzes.get(channel.id)! }));
  const status = planStatus(answer, plan, subjects.flatMap((subject) => subject.quizzes), reviews, today);
  if (!status) return null;
  const { part, daysToExam, left, neededPerDay, pace, mocks, isOnTrack } = status;
  const parts = partsOf(plan);
  const at = parts.findIndex((entry) => entry.part === part);
  const mockChannel = nextMock(subjects.map(({ id }) => id), answer.mocks);

  return (
    <section aria-label="Plan" className="surface space-y-4 p-4">
      <div className="flex flex-wrap items-center gap-3">
        <p className="text-lg font-semibold tabular-nums">
          {daysToExam ? `${daysToExam} ${plural(daysToExam, 'day', 'days')} until CSCA` : 'CSCA is today'}
        </p>
        {isOnTrack !== null && (
          <span className={isOnTrack ? 'badge badge-success badge-soft' : 'badge badge-warning badge-soft'}>{isOnTrack ? 'On track' : 'Behind'}</span>
        )}
        <Button size="sm" appearance="ghost" shape="square" className="ml-auto" aria-label="Edit the plan" title="Edit the plan" onClick={() => setIsEditing(true)}>
          <Pencil className="h-4 w-4" />
        </Button>
      </div>
      <ol className="grid gap-2 sm:grid-cols-3">
        {parts.map(({ part: id, until }, place) => (
          <li
            key={id}
            aria-current={place === at ? 'step' : undefined}
            className={`border-t-4 pt-2 ${place < at ? 'border-success' : place === at ? 'border-primary' : 'border-base-content/20'}`}
          >
            <p className={place === at ? 'font-semibold' : 'text-base-content/70'}>{NAMES[id]}</p>
            <p className="text-sm text-base-content/70">Until {dayText(until)}</p>
          </li>
        ))}
      </ol>
      {part === 'new' && left > 0 && (
        <p className="tabular-nums">
          {left.toLocaleString()} new {plural(left, 'quiz', 'quizzes')} left, {rate(neededPerDay)} a day.
          {pace > 0 && ` Lately ${rate(pace)} a day.`}
        </p>
      )}
      {part === 'review' && left > 0 && (
        <p className="tabular-nums">
          {left.toLocaleString()} {plural(left, 'quiz is', 'quizzes are')} still new.
        </p>
      )}
      {part !== 'exam' && (
        <ul className="space-y-3">
          {subjects.map(({ id, name, quizzes: all }) => {
            const open = nextNew(all, reviews).length;
            return (
              <li key={id} className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="w-20 truncate">#{name}</span>
                <progress className="progress progress-primary min-w-10 flex-1" aria-label={`Practiced quizzes of ${name}`} value={all.length - open} max={all.length} />
                <span className="text-sm text-base-content/70 tabular-nums">
                  {all.length - open} / {all.length}
                </span>
                {open > 0 && (
                  <Link className={BTN.action} to={`/quiz?channel=${id}&new=1`}>
                    Learn new
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {mocks.goal > 0 && (
        <div className="flex flex-wrap items-center gap-3">
          <p className="tabular-nums">
            {mocks.done} of {mocks.goal} {plural(mocks.goal, 'mock exam', 'mock exams')} this week
          </p>
          {mocks.done < mocks.goal && mockChannel && (
            <Link className={BTN.actionPrimary} to={`/quiz?channel=${mockChannel}&tab=mock`}>
              Take one in #{subjects.find(({ id }) => id === mockChannel)?.name}
            </Link>
          )}
        </div>
      )}
      {isEditing && <PlanModal plan={plan} onClose={() => setIsEditing(false)} />}
    </section>
  );
}

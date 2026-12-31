import { useState } from 'react';
import MathText from '../../components/ui/MathText';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Archive, ArrowLeft, MoveRight, Pencil, RotateCcw, Trash2 } from 'lucide-react';
import { deleteStemAttemptFn, deleteStemExerciseFn, getStemExerciseFn, updateStemExerciseFn } from '../../api/stemApi';
import ActionMenu from '../../components/ui/ActionMenu';
import QueryError from '../../components/ui/QueryError';
import { PageLoader } from '../../components/ui/Spinner';
import { useDateFormatting } from '../../hooks/useDateFormatting';
import { confirmDialog } from '../../utils/confirmDialog';
import { zonedDayTimeToUtc } from '../../utils/timezone';
import { plural } from '../../utils/plural';
import CardModal from '../components/CardModal';
import ExerciseEditModal from '../components/ExerciseEditModal';
import ExercisePhotos from '../components/ExercisePhotos';
import ExerciseMoveModal from '../components/ExerciseMoveModal';
import ResultMark from '../components/ResultMark';
import TopicChips from '../components/TopicChips';
import TryEditModal from '../components/TryEditModal';
import { exerciseName, exercisePlace, secondsText, CAUSE_LABELS, SOURCE_LABELS, xpText } from '../labels';
import { stemKeys } from '../queryKeys';
import { isCard } from '../runExercise';
import { useStemChange, useStemResources, useStemTopics } from '../queries';
import type { StemAttempt, StemExerciseDetail } from '../types';

export default function ExerciseScreen() {
  const { id = '' } = useParams();
  const { data, isError, error, isFetching, refetch } = useQuery({
    queryKey: stemKeys.exercise(id),
    queryFn: () => getStemExerciseFn(id),
  });
  if (!data)
    return isError ? (
      <QueryError error={error} onRetry={() => void refetch()} retrying={isFetching} />
    ) : (
      <PageLoader />
    );
  return <Exercise key={data._id} exercise={data} />;
}

type Dialog = { kind: 'edit' | 'move' } | { kind: 'try'; attempt: StemAttempt };

function Exercise({ exercise }: { exercise: StemExerciseDetail }) {
  const navigate = useNavigate();
  const { formatDateOnly, timezone } = useDateFormatting();
  const retire = useStemChange((retired: boolean) =>
    updateStemExerciseFn(exercise._id, { retired }),
  );
  const { tree } = useStemTopics();
  const { data: resources } = useStemResources();
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const close = () => setDialog(null);
  const { where, attempts } = exercise;

  const resource = resources?.find((other) => other._id === where.resourceId);
  // A deleted resource has no page. Until the list arrives, the resource counts as not deleted.
  const hasPage = where.resourceId && (resource || !resources);
  const card = isCard(exercise) ? { _id: exercise._id, question: where.text ?? '', answer: exercise.answer ?? '', topics: exercise.topics } : null;
  const back = card ? '/stem/cards' : hasPage ? `/stem/resources/${where.resourceId}?tab=exercises` : '/stem/logs';
  const leave = () => navigate(back, { replace: true });
  const remove = useStemChange(() => deleteStemExerciseFn(exercise._id), { onSuccess: leave });
  const removeTry = useStemChange((attempt: StemAttempt) => deleteStemAttemptFn(attempt._id), {
    // An exercise without a try does not exist.
    onSuccess: () => attempts.length === 1 && leave(),
  });

  const hasProblem = Boolean(exercise.problem || exercise.photos.length);
  const askDelete = async () => {
    const confirmed = await confirmDialog(
      `This deletes ${attempts.length === 1 ? 'its try' : `its ${attempts.length} tries`}${hasProblem ? ', and its text and photos' : ''}. ${card ? '' : 'The logs stay. '}You cannot undo this.`,
      { title: card ? 'Delete this card?' : `Delete “${exerciseName(where)}”?`, destructive: true },
    );
    if (confirmed) remove.mutate(undefined);
  };
  const askDeleteTry = async (attempt: StemAttempt) => {
    const confirmed = await confirmDialog(
      attempts.length === 1 && card
        ? 'This is its only try, so the card is new again.'
        : attempts.length === 1
        ? `This is its only try, so the exercise goes too${hasProblem ? ', with its text and photos' : ''}.`
        : 'You cannot undo this.',
      { title: `Delete the try of ${formatDateOnly(attempt.date)}?`, destructive: true },
    );
    if (confirmed) removeTry.mutate(attempt);
  };

  const place = exercisePlace(exercise);
  return (
    <div className="space-y-6">
      <Link
        to={back}
        className="inline-flex items-center gap-1.5 text-sm text-base-content/70 hover:text-base-content"
      >
        <ArrowLeft className="h-4 w-4" />
        {card ? 'Formula cards' : (resource?.title ?? 'Logs')}
      </Link>
      <header className="surface space-y-3 p-4 sm:p-6">
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <h1 className="text-xl font-bold break-words sm:text-2xl"><MathText text={exerciseName(where)} /></h1>
            {place && <p className="break-words text-base-content/80">{place}</p>}
          </div>
          <ActionMenu
            label={card ? 'Options for the card' : 'Options for the exercise'}
            actions={[
              { label: 'Edit', icon: Pencil, onSelect: () => setDialog({ kind: 'edit' }) },
              exercise.retired
                ? { label: 'Bring back to the reviews', icon: RotateCcw, onSelect: () => retire.mutate(false) }
                : { label: 'Retire from the reviews', icon: Archive, disabled: !exercise.dueOn, onSelect: () => retire.mutate(true) },
              ...(card ? [] : [{ label: 'Move', icon: MoveRight, onSelect: () => setDialog({ kind: 'move' }) }]),
              {
                label: 'Delete',
                icon: Trash2,
                destructive: true,
                onSelect: () => void askDelete(),
              },
            ]}
          />
        </div>
        <p className="flex flex-wrap items-center gap-2 text-sm">
          {card ? 'Formula card' : exercise.difficulty ? `Difficulty ${exercise.difficulty} of 5` : 'No difficulty'}
          {exercise.unsure && (
            <span className="badge badge-warning badge-soft badge-sm">Unsure</span>
          )}
          {exercise.retired && <span className="badge badge-sm">Retired</span>}
          {exercise.dueOn && (
            <span>
              · next review: {formatDateOnly(zonedDayTimeToUtc(exercise.dueOn, '12:00', timezone))}
            </span>
          )}
        </p>
        <TopicChips tree={tree} topics={exercise.topics} />
        {card && (
          <p className="overflow-x-auto overflow-y-hidden break-words whitespace-pre-line"><MathText text={card.answer} /></p>
        )}
        {exercise.note && (
          <p className="text-sm overflow-x-auto overflow-y-hidden break-words whitespace-pre-line"><MathText text={exercise.note} /></p>
        )}
      </header>

      {!card && (
        <div className="surface space-y-6 p-4 sm:p-6">
          <ExercisePhotos exercise={exercise} kind="problem" title="Problem" />
          <ExercisePhotos exercise={exercise} kind="work" title="Your work" />
        </div>
      )}

      <section className="space-y-3" aria-labelledby="stem-tries">
        <h2 id="stem-tries" className="text-xl font-semibold">
          {attempts.length} {plural(attempts.length, 'try', 'tries')}
        </h2>
        <ul className="surface divide-y divide-base-300">
          {[...attempts].reverse().map((attempt) => (
            <li key={attempt._id} className="flex items-center gap-3 px-4 py-2">
              <ResultMark result={attempt.result} />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">
                  <span aria-hidden="true">
                    {attempt.result === 'right' ? 'Right' : 'Wrong'} ·{' '}
                  </span>
                  {formatDateOnly(attempt.date)}
                </p>
                <p className="text-xs text-base-content/70">
                  {[attempt.cause && CAUSE_LABELS[attempt.cause], SOURCE_LABELS[attempt.source], attempt.seconds && secondsText(attempt.seconds), attempt.xp > 0 && xpText(attempt.xp)]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </div>
              {attempt.logId && (
                <Link to={`/stem/logs/${attempt.logId}`} className="link text-sm">
                  Open log
                </Link>
              )}
              <ActionMenu
                label={`Options for the try of ${formatDateOnly(attempt.date)}`}
                actions={[
                  {
                    label: 'Edit',
                    icon: Pencil,
                    onSelect: () => setDialog({ kind: 'try', attempt }),
                  },
                  {
                    label: 'Delete',
                    icon: Trash2,
                    destructive: true,
                    onSelect: () => void askDeleteTry(attempt),
                  },
                ]}
              />
            </li>
          ))}
        </ul>
      </section>

      {dialog?.kind === 'edit' && card && <CardModal card={card} topics={card.topics} onClose={close} />}
      {dialog?.kind === 'edit' && !card && (
        <ExerciseEditModal exercise={exercise} tree={tree} onClose={close} />
      )}
      {dialog?.kind === 'move' && (
        <ExerciseMoveModal
          exercise={exercise}
          onClose={close}
          onMoved={(id) => {
            close();
            navigate(`/stem/exercises/${id}`, { replace: true });
          }}
        />
      )}
      {dialog?.kind === 'try' && <TryEditModal attempt={dialog.attempt} onClose={close} />}
    </div>
  );
}

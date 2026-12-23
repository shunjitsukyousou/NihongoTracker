import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { toast } from 'react-toastify';
import { deleteStudyGoalFn, type StudyGoal } from '../api/studyApi';
import { useStudyGoals } from '../hooks/useStudy';
import { minutesText } from '../stem/labels';
import { getApiErrorMessage } from '../utils/apiError';
import GoalTile from './GoalTile';
import StudyGoalModal from './StudyGoalModal';
import Button from './ui/Button';
import QueryError from './ui/QueryError';

/** The combined goals with their progress, without a title. Nothing shows when there are none. */
export function StudyGoalTiles() {
  const { data: goals = [] } = useStudyGoals();
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState<StudyGoal | null>(null);
  const remove = useMutation({
    mutationFn: deleteStudyGoalFn,
    onError: (error) => toast.error(getApiErrorMessage(error)),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['study', 'goals'] }),
  });
  if (!goals.length) return null;
  return (
    <>
      <ul className="grid gap-3 sm:grid-cols-2">
        {goals.map((goal) => (
          <GoalTile
            key={goal._id}
            name={`All study, ${minutesText(goal.target)} each ${goal.period === 'daily' ? 'day' : 'week'}`}
            title="All study"
            period={goal.period === 'daily' ? 'Today' : 'This week'}
            progress={goal.progress}
            target={goal.target}
            progressText={minutesText(goal.progress)}
            targetText={minutesText(goal.target)}
            boxClass="surface"
            onEdit={() => setEditing(goal)}
            onDelete={() => remove.mutate(goal._id)}
          >
            <p className="mt-2 flex flex-wrap justify-between gap-x-4 text-sm text-base-content/80 tabular-nums">
              <span>Languages {minutesText(goal.languages)}</span>
              <span>STEM {minutesText(goal.stem)}</span>
            </p>
          </GoalTile>
        ))}
      </ul>
      {editing && <StudyGoalModal goal={editing} onClose={() => setEditing(null)} />}
    </>
  );
}

/** The combined goals with a title and a button for a new one. */
export default function StudyGoals() {
  const { data, isError, error, isFetching, refetch } = useStudyGoals();
  const [adding, setAdding] = useState(false);
  return (
    <section className="space-y-3" aria-label="Combined goals">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">Combined goals</h2>
        <Button size="sm" onClick={() => setAdding(true)}>
          <Plus className="h-4 w-4" />
          Goal
        </Button>
      </div>
      {data ? (
        data.length ? (
          <StudyGoalTiles />
        ) : (
          <p className="surface px-4 py-6 text-center text-base-content/70">No goals for languages and STEM together yet</p>
        )
      ) : isError ? (
        <QueryError error={error} onRetry={() => void refetch()} retrying={isFetching} />
      ) : (
        <div className="skeleton h-28 rounded-box" />
      )}
      {adding && <StudyGoalModal onClose={() => setAdding(false)} />}
    </section>
  );
}

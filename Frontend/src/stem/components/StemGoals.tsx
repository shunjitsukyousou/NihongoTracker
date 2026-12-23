import { useState } from 'react';
import { CircleCheck, Pencil, Plus, Trash2 } from 'lucide-react';
import { deleteStemGoalFn } from '../../api/stemApi';
import ActionMenu from '../../components/ui/ActionMenu';
import Button from '../../components/ui/Button';
import QueryError from '../../components/ui/QueryError';
import { confirmDialog } from '../../utils/confirmDialog';
import { formatDateInTimezone } from '../../utils/timezone';
import { numberText } from '../../utils/numberText';
import { plural } from '../../utils/plural';
import { minutesText } from '../labels';
import { useStemChange, useStemGoals, useStemTopics } from '../queries';
import type { TopicTree } from '../topicTree';
import type { GoalDates, StemGoal } from '../types';
import GoalFormModal from './GoalFormModal';
import TopicDot from './TopicDot';

const amountText = (metric: StemGoal['metric'], amount: number) =>
  metric === 'minutes' ? minutesText(amount) : `${numberText(amount)} ${plural(amount, 'exercise', 'exercises')}`;

const placeName = (goal: StemGoal, tree: TopicTree) =>
  goal.resource ? (goal.resourceTitle ?? '') : goal.topic ? (tree.get(goal.topic)?.name ?? '') : 'All STEM';

const dayText = (day: string) =>
  formatDateInTimezone(`${day}T00:00:00Z`, 'UTC', { year: 'numeric', month: 'short', day: 'numeric' });

/** Such as "Math, 30 min each day". */
function goalName(goal: StemGoal, tree: TopicTree): string {
  const when = goal.dates ? `by ${dayText(goal.dates.end)}` : goal.period === 'daily' ? 'each day' : 'each week';
  return `${placeName(goal, tree)}, ${amountText(goal.metric, goal.target)} ${when}`;
}

function periodText({ period, dates }: StemGoal): string {
  if (!dates) return period === 'daily' ? 'Today' : 'This week';
  if (!dates.daysLeft) return `Ended ${dayText(dates.end)}`;
  return `By ${dayText(dates.end)}, ${numberText(dates.daysLeft)} ${plural(dates.daysLeft, 'day', 'days')} left`;
}

/** What today needs for a goal with a date. */
function Pace({ metric, dates }: { metric: StemGoal['metric']; dates: GoalDates }) {
  if (!dates.daysLeft || !dates.perDay) return null;
  const amount = amountText(metric, dates.perDay);
  if (!dates.hasStarted) {
    return (
      <p className="mt-2 text-sm text-base-content/80">
        {amount} each day from {dayText(dates.start)}
      </p>
    );
  }
  const done = metric === 'minutes' ? minutesText(dates.today) : numberText(dates.today);
  return (
    <p className="mt-2 flex flex-wrap items-center justify-between gap-2 text-sm text-base-content/80">
      <span className="tabular-nums">
        Today: {done} of {amount}
      </span>
      <span className={dates.isOnTrack ? 'badge badge-success badge-sm' : 'badge badge-warning badge-sm'}>
        {dates.isOnTrack ? 'On track' : 'Behind'}
      </span>
    </p>
  );
}

/** The goals with their progress, without a title. Nothing shows when there are none. */
export function GoalTiles({ boxClass }: { boxClass: 'surface' | 'surface-muted' }) {
  const { data: goals = [] } = useStemGoals();
  const { tree } = useStemTopics();
  const [editing, setEditing] = useState<StemGoal | null>(null);
  const remove = useStemChange(deleteStemGoalFn);
  if (!goals.length) return null;

  const askDelete = async (goal: StemGoal) => {
    const confirmed = await confirmDialog(goalName(goal, tree), { title: 'Delete this goal?', confirmLabel: 'Delete', destructive: true });
    if (confirmed) remove.mutate(goal._id);
  };
  return (
    <>
      <ul className="grid gap-3 sm:grid-cols-2">
        {goals.map((goal) => (
          <li key={goal._id} className={`${boxClass} min-w-0 p-4`} aria-label={goalName(goal, tree)}>
            <Goal goal={goal} tree={tree} onEdit={() => setEditing(goal)} onDelete={() => void askDelete(goal)} />
          </li>
        ))}
      </ul>
      {editing && <GoalFormModal goal={editing} onClose={() => setEditing(null)} />}
    </>
  );
}

function Goal({ goal, tree, onEdit, onDelete }: { goal: StemGoal; tree: TopicTree; onEdit: () => void; onDelete: () => void }) {
  const { metric, progress, target, topic, dates } = goal;
  const isDone = progress >= target;
  return (
    <>
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 text-sm font-medium">
            {topic && <TopicDot color={tree.color(topic)} />}
            <span className="min-w-0 break-words">{placeName(goal, tree)}</span>
          </p>
          <p className="text-xs text-base-content/70">{periodText(goal)}</p>
        </div>
        {isDone && <CircleCheck className="mt-1 h-5 w-5 shrink-0 text-success" role="img" aria-label="Done" />}
        <ActionMenu
          label={`Options for the goal ${goalName(goal, tree)}`}
          actions={[
            { label: 'Edit', icon: Pencil, onSelect: onEdit },
            { label: 'Delete', icon: Trash2, destructive: true, onSelect: onDelete },
          ]}
        />
      </div>
      <p className="mt-1 text-sm text-base-content/80 tabular-nums">
        <span className="text-xl font-bold text-base-content">{metric === 'minutes' ? minutesText(progress) : numberText(progress)}</span>{' '}
        of {amountText(metric, target)}
      </p>
      <progress
        className={isDone ? 'progress progress-success mt-2 w-full' : 'progress progress-primary mt-2 w-full'}
        value={Math.min(progress, target)}
        max={target}
        aria-label="Progress"
      />
      {dates && !isDone && <Pace metric={metric} dates={dates} />}
    </>
  );
}

/** The goals with a title and a button for a new one. */
export default function StemGoals({ title = 'Goals' }: { title?: string }) {
  const { data, isError, error, isFetching, refetch } = useStemGoals();
  const [adding, setAdding] = useState(false);
  return (
    <section className="space-y-3" aria-label="STEM goals">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">{title}</h2>
        <Button size="sm" onClick={() => setAdding(true)}>
          <Plus className="h-4 w-4" />
          Goal
        </Button>
      </div>
      {data ? (
        data.length ? (
          <GoalTiles boxClass="surface" />
        ) : (
          <p className="surface px-4 py-6 text-center text-base-content/70">No STEM goals yet</p>
        )
      ) : isError ? (
        <QueryError error={error} onRetry={() => void refetch()} retrying={isFetching} />
      ) : (
        <div className="skeleton h-28 rounded-box" />
      )}
      {adding && <GoalFormModal onClose={() => setAdding(false)} />}
    </section>
  );
}

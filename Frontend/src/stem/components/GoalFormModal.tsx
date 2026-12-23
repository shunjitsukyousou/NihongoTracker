import { useState } from 'react';
import { addStemGoalFn, updateStemGoalFn } from '../../api/stemApi';
import Button from '../../components/ui/Button';
import DropdownSelect from '../../components/ui/DropdownSelect';
import Field from '../../components/ui/Field';
import Modal from '../../components/ui/Modal';
import { getApiErrorMessage } from '../../utils/apiError';
import { whole } from '../logForm';
import { useStemChange, useStemTopics } from '../queries';
import { GOAL_METRICS, GOAL_PERIODS, type GoalMetric, type GoalPeriod, type StemGoal } from '../types';
import TopicFilter from './TopicFilter';

const METRIC_LABELS: Record<GoalMetric, string> = { minutes: 'Time', exercises: 'Exercises' };
const PERIOD_LABELS: Record<GoalPeriod, string> = { daily: 'Each day', weekly: 'Each week' };
/** The highest target of one day, as in `Stem/src/goals.rs`. */
const DAY_LIMITS: Record<GoalMetric, number> = { minutes: 24 * 60, exercises: 1000 };

/** Adds a goal, or changes one. */
export default function GoalFormModal({ goal, onClose }: { goal?: StemGoal; onClose: () => void }) {
  const { tree } = useStemTopics();
  const [metric, setMetric] = useState<GoalMetric>(goal?.metric ?? 'minutes');
  const [period, setPeriod] = useState<GoalPeriod>(goal?.period ?? 'daily');
  const [topic, setTopic] = useState(goal?.topic ?? null);
  const [target, setTarget] = useState(goal ? String(goal.target) : '');
  const [error, setError] = useState<string>();
  const max = DAY_LIMITS[metric] * (period === 'weekly' ? 7 : 1);

  const save = useStemChange(
    async (value: number) => {
      const fields = { metric, period, topic, target: value };
      await (goal ? updateStemGoalFn(goal._id, fields) : addStemGoalFn(fields));
    },
    { showsError: true, onSuccess: onClose },
  );

  const submit = () => {
    const value = whole(target, max);
    setError(value ? undefined : `Enter a whole number from 1 to ${max}.`);
    if (value && !save.isPending) save.mutate(value);
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={goal ? 'Edit goal' : 'New STEM goal'}
      size="sm"
      actions={
        <>
          <Button appearance="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="stem-goal-form" variant="primary" loading={save.isPending}>
            Save
          </Button>
        </>
      }
    >
      <form
        id="stem-goal-form"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <div className="grid grid-cols-2 gap-x-4">
          <Field label="Goal for">
            <DropdownSelect
              aria-label="Goal for"
              className="w-full min-w-0"
              value={metric}
              onChange={(event) => setMetric(event.target.value as GoalMetric)}
            >
              {GOAL_METRICS.map((value) => (
                <option key={value} value={value}>
                  {METRIC_LABELS[value]}
                </option>
              ))}
            </DropdownSelect>
          </Field>
          <Field label="Period">
            <DropdownSelect
              aria-label="Period"
              className="w-full min-w-0"
              value={period}
              onChange={(event) => setPeriod(event.target.value as GoalPeriod)}
            >
              {GOAL_PERIODS.map((value) => (
                <option key={value} value={value}>
                  {PERIOD_LABELS[value]}
                </option>
              ))}
            </DropdownSelect>
          </Field>
        </div>
        <Field
          label={metric === 'minutes' ? 'Minutes' : 'Number of exercises'}
          required
          error={error}
          hint={metric === 'exercises' ? 'Repeated exercises and reviews count too.' : undefined}
        >
          {(id) => (
            <input
              id={id}
              inputMode="numeric"
              className="input w-full focus:input-primary"
              value={target}
              onChange={(event) => {
                setTarget(event.target.value);
                setError(undefined);
              }}
            />
          )}
        </Field>
        <Field label="Topic">
          <TopicFilter topic={topic} tree={tree} onChange={setTopic} />
        </Field>
        {save.error && (
          <p role="alert" className="mt-2 text-sm text-error">
            {getApiErrorMessage(save.error)}
          </p>
        )}
      </form>
    </Modal>
  );
}

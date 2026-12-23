import { useState } from 'react';
import { addStemGoalFn, updateStemGoalFn } from '../../api/stemApi';
import Button from '../../components/ui/Button';
import DatePickerInput from '../../components/ui/DatePickerInput';
import DropdownSelect from '../../components/ui/DropdownSelect';
import Field from '../../components/ui/Field';
import Modal from '../../components/ui/Modal';
import { useTimezone } from '../../hooks/useTimezone';
import { getApiErrorMessage } from '../../utils/apiError';
import { parseDateValue } from '../../utils/dateInput';
import { getDayKeyInTimezone, shiftByDayStart } from '../../utils/timezone';
import { whole } from '../logForm';
import { useStemChange, useStemResources, useStemTopics } from '../queries';
import { GOAL_METRICS, GOAL_PERIODS, type GoalMetric, type GoalPeriod, type StemGoal } from '../types';
import TopicFilter from './TopicFilter';

const METRIC_LABELS: Record<GoalMetric, string> = { minutes: 'Time', exercises: 'Exercises' };
const PERIOD_LABELS: Record<GoalPeriod, string> = { daily: 'Each day', weekly: 'Each week', dated: 'Until a date' };
/** The highest target of one day, as in `Stem/src/goals.rs`. */
const DAY_LIMITS: Record<GoalMetric, number> = { minutes: 24 * 60, exercises: 1000 };
const MAX_DAYS = 3660;

interface Errors {
  target?: string;
  start?: string;
  end?: string;
}

/** The number of days from the first to the last one, which both count. */
function daysBetween(start: string, end: string): number {
  const [first, last] = [start, end].map((day) => Date.parse(`${day}T00:00:00Z`));
  return Math.round((last - first) / 86_400_000) + 1;
}

/** Adds a goal, or changes one. */
export default function GoalFormModal({ goal, onClose }: { goal?: StemGoal; onClose: () => void }) {
  const { tree } = useStemTopics();
  const { data: resources = [] } = useStemResources();
  const { timezone, dayStartHour } = useTimezone();
  const today = getDayKeyInTimezone(shiftByDayStart(new Date(), dayStartHour), timezone);
  const [metric, setMetric] = useState<GoalMetric>(goal?.metric ?? 'minutes');
  const [period, setPeriod] = useState<GoalPeriod>(goal?.period ?? 'daily');
  const [topic, setTopic] = useState(goal?.topic ?? null);
  const [target, setTarget] = useState(goal ? String(goal.target) : '');
  const [resource, setResource] = useState(goal?.resource ?? null);
  const [start, setStart] = useState(goal?.dates?.start ?? today);
  const [end, setEnd] = useState(goal?.dates?.end ?? '');
  const [errors, setErrors] = useState<Errors>({});
  const isDated = period === 'dated';
  const isDeleted = Boolean(goal?.resource) && !resources.some((other) => other._id === goal?.resource);

  const save = useStemChange(
    async (value: number) => {
      const fields = {
        metric,
        period,
        topic: isDated && resource ? null : topic,
        target: value,
        ...(isDated && {
          start,
          end,
          // A goal can keep a deleted resource, but cannot select it again.
          resource: resource === goal?.resource ? undefined : resource,
        }),
      };
      await (goal ? updateStemGoalFn(goal._id, fields) : addStemGoalFn(fields));
    },
    { showsError: true, onSuccess: onClose },
  );

  const submit = () => {
    const found: Errors = {};
    let days = period === 'weekly' ? 7 : 1;
    if (isDated) {
      if (!parseDateValue(start)) found.start = 'Enter a date.';
      if (!parseDateValue(end)) found.end = 'Enter a date.';
      else if (end < today && end !== goal?.dates?.end) found.end = 'Select today or a later day.';
      else if (!found.start) {
        days = daysBetween(start, end);
        if (days < 1) found.start = 'Select a day that is not after the last day.';
        else if (days > MAX_DAYS) found.end = 'A goal can last 10 years at most.';
      }
    }
    // Wrong dates give no limit for the target.
    const max = DAY_LIMITS[metric] * (found.start || found.end ? MAX_DAYS : days);
    const value = whole(target, max);
    if (!value) found.target = `Enter a whole number from 1 to ${max}.`;
    setErrors(found);
    if (value && !Object.keys(found).length && !save.isPending) save.mutate(value);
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
          error={errors.target}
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
                setErrors({ ...errors, target: undefined });
              }}
            />
          )}
        </Field>
        {isDated && (
          <>
            <div className="grid gap-x-4 sm:grid-cols-2">
              <Field label="First day" required error={errors.start}>
                {(id) => (
                  <DatePickerInput
                    id={id}
                    value={start}
                    className={errors.start ? 'input-error' : ''}
                    onChange={(day) => {
                      setStart(day);
                      setErrors({ ...errors, start: undefined });
                    }}
                  />
                )}
              </Field>
              <Field label="Last day" required error={errors.end}>
                {(id) => (
                  <DatePickerInput
                    id={id}
                    value={end}
                    min={today}
                    className={errors.end ? 'input-error' : ''}
                    onChange={(day) => {
                      setEnd(day);
                      setErrors({ ...errors, end: undefined });
                    }}
                  />
                )}
              </Field>
            </div>
            <Field label="Resource">
              <DropdownSelect
                aria-label="Resource"
                className="w-full min-w-0"
                value={resource ?? ''}
                onChange={(event) => setResource(event.target.value || null)}
              >
                <option value="">None</option>
                {isDeleted && <option value={goal!.resource!}>{goal!.resourceTitle} (deleted)</option>}
                {resources.map((other) => (
                  <option key={other._id} value={other._id}>
                    {other.title}
                  </option>
                ))}
              </DropdownSelect>
            </Field>
          </>
        )}
        {!(isDated && resource) && (
          <Field label="Topic">
            <TopicFilter topic={topic} tree={tree} onChange={setTopic} />
          </Field>
        )}
        {save.error && (
          <p role="alert" className="mt-2 text-sm text-error">
            {getApiErrorMessage(save.error)}
          </p>
        )}
      </form>
    </Modal>
  );
}

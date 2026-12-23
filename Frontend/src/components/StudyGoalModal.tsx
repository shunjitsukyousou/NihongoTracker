import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { addStudyGoalFn, updateStudyGoalFn, type StudyGoal } from '../api/studyApi';
import { getApiErrorMessage } from '../utils/apiError';
import Button from './ui/Button';
import DropdownSelect from './ui/DropdownSelect';
import Field from './ui/Field';
import Modal from './ui/Modal';

const DAY_MINUTES = 24 * 60;

/** Adds a goal for the time of both sides, or changes one. */
export default function StudyGoalModal({ goal, onClose }: { goal?: StudyGoal; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [period, setPeriod] = useState<StudyGoal['period']>(goal?.period ?? 'daily');
  const [target, setTarget] = useState(goal ? String(goal.target) : '');
  const [error, setError] = useState<string>();
  const save = useMutation({
    mutationFn: (minutes: number) => {
      const fields = { period, target: minutes };
      return goal ? updateStudyGoalFn(goal._id, fields) : addStudyGoalFn(fields);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['study', 'goals'] });
      onClose();
    },
  });

  const submit = () => {
    const max = DAY_MINUTES * (period === 'weekly' ? 7 : 1);
    const minutes = /^\d+$/.test(target.trim()) ? Number(target) : 0;
    const isValid = minutes >= 1 && minutes <= max;
    setError(isValid ? undefined : `Enter a whole number from 1 to ${max}.`);
    if (isValid && !save.isPending) save.mutate(minutes);
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={goal ? 'Edit goal' : 'New combined goal'}
      size="sm"
      actions={
        <>
          <Button appearance="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="study-goal-form" variant="primary" loading={save.isPending}>
            Save
          </Button>
        </>
      }
    >
      <form
        id="study-goal-form"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <Field label="Period">
          <DropdownSelect
            aria-label="Period"
            className="w-full"
            value={period}
            onChange={(event) => setPeriod(event.target.value as StudyGoal['period'])}
          >
            <option value="daily">Each day</option>
            <option value="weekly">Each week</option>
          </DropdownSelect>
        </Field>
        <Field label="Minutes" required error={error}>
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
        {save.error && (
          <p role="alert" className="mt-2 text-sm text-error">
            {getApiErrorMessage(save.error)}
          </p>
        )}
      </form>
    </Modal>
  );
}

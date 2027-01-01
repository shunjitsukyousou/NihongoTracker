import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { quizKeys, setExamPlanFn, type ExamPlan } from '../../api/quizApi';
import Button from '../../components/ui/Button';
import DatePickerInput from '../../components/ui/DatePickerInput';
import Field from '../../components/ui/Field';
import Modal from '../../components/ui/Modal';
import { getApiErrorMessage } from '../../utils/apiError';
import { confirmDialog } from '../../utils/confirmDialog';
import { FIRST_PLAN, planErrors } from '../plan';

/** The server takes at most this many mock exams for a week. */
const MAX_MOCKS = 14;

const DAYS = [
  ['newUntil', 'New quizzes until'],
  ['reviewUntil', 'Reviews until'],
  ['examOn', 'Exam on'],
] as const;

const MOCKS = [
  ['reviewMocks', 'Mock exams a week, with the reviews'],
  ['examMocks', 'Mock exams a week, before the exam'],
] as const;

interface PlanModalProps {
  /** Null for a new plan. */
  plan: ExamPlan | null;
  onClose: () => void;
}

export default function PlanModal({ plan, onClose }: PlanModalProps) {
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState(plan ?? FIRST_PLAN);
  const [isChecked, setIsChecked] = useState(false);
  const errors = isChecked ? planErrors(draft) : {};
  const save = useMutation({
    mutationFn: setExamPlanFn,
    onSuccess: (answer) => {
      queryClient.setQueryData(quizKeys.plan, answer);
      onClose();
    },
    onError: (error) => toast.error(getApiErrorMessage(error)),
  });
  const submit = () => {
    setIsChecked(true);
    if (!Object.keys(planErrors(draft)).length) save.mutate(draft);
  };
  const remove = async () => {
    if (await confirmDialog('Remove the exam plan? Your quizzes and mock exams stay.', { destructive: true, confirmLabel: 'Remove' })) save.mutate(null);
  };
  return (
    <Modal
      open
      title="Exam plan"
      onClose={onClose}
      actions={
        <>
          {plan && (
            <Button appearance="ghost" className="mr-auto" disabled={save.isPending} onClick={() => void remove()}>
              Remove
            </Button>
          )}
          <Button appearance="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={save.isPending} onClick={submit}>Save</Button>
        </>
      }
    >
      <div className="space-y-2">
        {DAYS.map(([field, label]) => (
          <Field key={field} label={label} error={errors[field]}>
            {(id) => <DatePickerInput id={id} value={draft[field]} onChange={(day) => setDraft((old) => ({ ...old, [field]: day }))} />}
          </Field>
        ))}
        {MOCKS.map(([field, label]) => (
          <Field key={field} label={label}>
            {(id) => (
              <input
                id={id}
                type="number"
                min={0}
                max={MAX_MOCKS}
                className="input w-full focus:input-primary"
                value={draft[field]}
                onChange={(event) => setDraft((old) => ({ ...old, [field]: Math.min(MAX_MOCKS, Math.max(0, Math.trunc(Number(event.target.value)))) }))}
              />
            )}
          </Field>
        ))}
      </div>
    </Modal>
  );
}

import { useState } from 'react';
import { updateStemExerciseFn } from '../../api/stemApi';
import Button from '../../components/ui/Button';
import Field from '../../components/ui/Field';
import { MathPreview } from '../../components/ui/MathText';
import Modal from '../../components/ui/Modal';
import { getApiErrorMessage } from '../../utils/apiError';
import { exerciseName } from '../labels';
import { useStemChange } from '../queries';
import type { StemExercise } from '../types';

/** Changes one text of an exercise: the note of the user, or what the problem says. */
export default function ExerciseTextModal({ exercise, field, onClose, onSaved }: {
  exercise: StemExercise;
  field: 'note' | 'problem';
  onClose: () => void;
  onSaved: (text: string) => void;
}) {
  const [text, setText] = useState(exercise[field]);
  const save = useStemChange(
    () => updateStemExerciseFn(exercise._id, { [field]: text.trim() }),
    { showsError: true, onSuccess: () => onSaved(text.trim()) },
  );
  return (
    <Modal
      open
      onClose={onClose}
      title={exerciseName(exercise.where)}
      actions={
        <>
          <Button appearance="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" loading={save.isPending} onClick={() => save.mutate(undefined)}>
            Save
          </Button>
        </>
      }
    >
      <Field
        label={field === 'note' ? 'Note' : 'Problem'}
        hint={'Write a formula in LaTeX: $\\frac{a}{b}$.'}
        error={save.error ? getApiErrorMessage(save.error) : undefined}
      >
        {(id) => (
          <textarea
            id={id}
            rows={field === 'note' ? 3 : 8}
            className="textarea w-full focus:textarea-primary"
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
        )}
      </Field>
      <MathPreview text={text} />
    </Modal>
  );
}

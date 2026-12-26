import { useState } from 'react';
import { AxiosError } from 'axios';
import { updateStemExerciseFn } from '../../api/stemApi';
import Button from '../../components/ui/Button';
import DropdownSelect from '../../components/ui/DropdownSelect';
import Field from '../../components/ui/Field';
import Modal from '../../components/ui/Modal';
import { getApiErrorMessage } from '../../utils/apiError';
import { confirmDialog } from '../../utils/confirmDialog';
import { MAX_NUMBER, whole } from '../logForm';
import { useStemChange, useStemResource, useStemResources } from '../queries';
import type { StemExerciseDetail } from '../types';

/** Gives an exercise another place. A place that has an exercise joins both. */
export default function ExerciseMoveModal({
  exercise,
  onMoved,
  onClose,
}: {
  exercise: StemExerciseDetail;
  /** Another place gives the exercise another ID. */
  onMoved: (id: string) => void;
  onClose: () => void;
}) {
  const { where } = exercise;
  const [resourceId, setResourceId] = useState(where.resourceId ?? '');
  const [sectionId, setSectionId] = useState(where.sectionId ?? '');
  const [number, setNumber] = useState(where.number === null ? '' : String(where.number));
  const [text, setText] = useState(where.text ?? '');
  const [error, setError] = useState<string>();
  const { data: resources = [] } = useStemResources();
  const { data: resource } = useStemResource(resourceId, Boolean(resourceId));

  const titles = new Map(resources.map((other) => [other._id, other.title]));
  if (where.resourceId && !titles.has(where.resourceId))
    titles.set(where.resourceId, `${exercise.resourceTitle} (deleted)`);
  const names = new Map(resource?.sections.map((section) => [section._id, section.name]));
  if (where.sectionId && resourceId === where.resourceId && !names.has(where.sectionId))
    names.set(where.sectionId, exercise.sectionName ?? 'Section');

  const save = useStemChange(
    (join: boolean) =>
      updateStemExerciseFn(exercise._id, {
        join,
        where: resourceId
          ? { resourceId, sectionId: sectionId || null, number: Number(number) }
          : { text: text.trim() || null },
      }),
    {
      showsError: true,
      onSuccess: (moved) => onMoved(moved._id),
    },
  );
  const submit = async () => {
    const wrong = resourceId ? !whole(number, MAX_NUMBER) : !text.trim();
    setError(
      wrong
        ? resourceId
          ? `Enter a number from 1 to ${MAX_NUMBER}.`
          : 'Write where this exercise is.'
        : undefined,
    );
    if (wrong) return;
    try {
      await save.mutateAsync(false);
    } catch (failure) {
      const code = failure instanceof AxiosError && failure.response?.data?.code;
      if (code !== 'stem.exerciseExists') return;
      save.reset();
      const confirmed = await confirmDialog(
        `Number ${Number(number)} has tries already. The tries, the problem texts, and the photos of both go together, and the exercise keeps the topics, difficulty, and note that number ${Number(number)} has now.`,
        { title: 'Join both exercises?', confirmLabel: 'Join' },
      );
      if (confirmed) save.mutate(true);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title="Move exercise"
      actions={
        <>
          <Button appearance="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" loading={save.isPending} onClick={() => void submit()}>
            Move
          </Button>
        </>
      }
    >
      <Field label="Resource">
        {(id) => (
          <DropdownSelect
            id={id}
            className="w-full min-w-0"
            value={resourceId}
            onChange={(event) => {
              setResourceId(event.target.value);
              setSectionId('');
            }}
          >
            <option value="">None</option>
            {[...titles].map(([other, title]) => (
              <option key={other} value={other}>
                {title}
              </option>
            ))}
          </DropdownSelect>
        )}
      </Field>
      {resourceId ? (
        <>
          {names.size > 0 && (
            <Field label="Section">
              {(id) => (
                <DropdownSelect
                  id={id}
                  className="w-full min-w-0"
                  value={sectionId}
                  onChange={(event) => setSectionId(event.target.value)}
                >
                  <option value="">No section</option>
                  {[...names].map(([other, name]) => (
                    <option key={other} value={other}>
                      {name}
                    </option>
                  ))}
                </DropdownSelect>
              )}
            </Field>
          )}
          <Field label="Number" error={error}>
            {(id) => (
              <input
                id={id}
                inputMode="numeric"
                className="input w-28 focus:input-primary"
                value={number}
                onChange={(event) => setNumber(event.target.value)}
              />
            )}
          </Field>
        </>
      ) : (
        <Field label="Where it is" error={error}>
          {(id) => (
            <input
              id={id}
              className="input w-full focus:input-primary"
              maxLength={300}
              value={text}
              onChange={(event) => setText(event.target.value)}
            />
          )}
        </Field>
      )}
      {save.error && (
        <p role="alert" className="text-sm text-error">
          {getApiErrorMessage(save.error)}
        </p>
      )}
    </Modal>
  );
}

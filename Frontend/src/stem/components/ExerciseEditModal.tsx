import { useState } from 'react';
import { updateStemExerciseFn } from '../../api/stemApi';
import Button from '../../components/ui/Button';
import Field from '../../components/ui/Field';
import Modal from '../../components/ui/Modal';
import { getApiErrorMessage } from '../../utils/apiError';
import { exerciseName } from '../labels';
import { subjectsOf } from '../logForm';
import { useStemChange } from '../queries';
import type { TopicTree } from '../topicTree';
import type { StemExerciseDetail } from '../types';
import DifficultyButtons from './DifficultyButtons';
import SubjectRatio from './SubjectRatio';
import TopicPicker from './TopicPicker';

/** Changes the fields of an exercise. All its tries have the same ones. */
export default function ExerciseEditModal({
  exercise,
  tree,
  onClose,
}: {
  exercise: StemExerciseDetail;
  tree: TopicTree;
  onClose: () => void;
}) {
  const [topics, setTopics] = useState(exercise.topics);
  const [difficulty, setDifficulty] = useState(exercise.difficulty);
  const [shares, setShares] = useState(exercise.shares);
  const [unsure, setUnsure] = useState(exercise.unsure);
  const [note, setNote] = useState(exercise.note);
  const [error, setError] = useState<string>();
  const subjects = subjectsOf(tree, topics);
  const isEmptyRatio = Boolean(shares) && !Object.values(shares!).some((part) => part > 0);

  const save = useStemChange(
    () =>
      updateStemExerciseFn(exercise._id, {
        topics,
        difficulty,
        shares: subjects.length > 1 ? shares : null,
        unsure,
        note: note.trim(),
      }),
    { showsError: true, onSuccess: onClose },
  );
  const submit = () => {
    const found = !topics.length
      ? 'Select a topic for this exercise.'
      : subjects.length > 1 && isEmptyRatio
        ? 'One subject needs a part above 0.'
        : undefined;
    setError(found);
    if (!found) save.mutate(undefined);
  };

  return (
    <Modal
      open
      onClose={onClose}
      title="Edit exercise"
      actions={
        <>
          <Button appearance="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" loading={save.isPending} onClick={submit}>
            Save
          </Button>
        </>
      }
    >
      <Field label="Difficulty">
        <DifficultyButtons label="Difficulty" value={difficulty} onSelect={setDifficulty} />
      </Field>
      <Field label="Topics" error={error}>
        <div className="space-y-3">
          <TopicPicker
            topics={topics}
            onChange={(ids) => {
              setTopics(ids);
              setError(undefined);
              // A ratio of other subjects says nothing about the new ones.
              if (subjectsOf(tree, ids).join() !== subjects.join()) setShares(null);
            }}
          />
          {subjects.length > 1 && (
            <SubjectRatio
              label={exerciseName(exercise.where)}
              subjects={subjects}
              shares={shares}
              tree={tree}
              onChange={setShares}
            />
          )}
        </div>
      </Field>
      <Field label="Note">
        {(id) => (
          <textarea
            id={id}
            rows={3}
            className="textarea w-full focus:textarea-primary"
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
        )}
      </Field>
      <label className="flex cursor-pointer items-center gap-2 py-2 text-sm">
        <input
          type="checkbox"
          className="checkbox checkbox-sm"
          checked={unsure}
          onChange={(event) => setUnsure(event.target.checked)}
        />
        I was unsure
      </label>
      {save.error && (
        <p role="alert" className="text-sm text-error">
          {getApiErrorMessage(save.error)}
        </p>
      )}
    </Modal>
  );
}

import { useState } from 'react';
import MathText from '../../components/ui/MathText';
import { Pencil } from 'lucide-react';
import { addStemPhotoFn, deleteStemPhotoFn } from '../../api/stemApi';
import Button from '../../components/ui/Button';
import { confirmDialog } from '../../utils/confirmDialog';
import { newOperationId } from '../../utils/operationId';
import { useStemChange } from '../queries';
import type { PhotoKind, StemExercise, StemPhoto } from '../types';
import AddPhotoButton from './AddPhotoButton';
import ExerciseTextModal from './ExerciseTextModal';
import PhotoList from './PhotoList';

/**
 * The problem of an exercise with its text and photos, or the photos of the work of the user. A change
 * saves at once. A review shows only the problem, because the work has the answer.
 */
export default function ExercisePhotos({ exercise, kind, title, onChanged }: {
  exercise: StemExercise;
  kind: PhotoKind;
  title: string;
  /** Gets the changed fields, for a page that keeps its own copy of the exercise. */
  onChanged?: (change: Partial<StemExercise>) => void;
}) {
  const [isWriting, setIsWriting] = useState(false);
  const { _id: id, photos } = exercise;
  const add = useStemChange(async (files: Blob[]) => {
    for (const file of files) {
      const saved = await addStemPhotoFn(id, kind, file, newOperationId());
      onChanged?.({ photos: saved.photos });
    }
  });
  const remove = useStemChange((photo: StemPhoto) => deleteStemPhotoFn(photo._id), {
    onSuccess: (_, photo) => onChanged?.({ photos: photos.filter((other) => other._id !== photo._id) }),
  });
  const askDelete = async (photo: StemPhoto) => {
    const confirmed = await confirmDialog('You cannot undo this.', { title: 'Delete this photo?', destructive: true });
    if (confirmed) remove.mutate(photo);
  };
  const text = kind === 'problem' && exercise.problem;

  return (
    <section aria-label={title} className="space-y-2">
      <div className="flex flex-wrap items-center gap-1">
        <h2 className="mr-auto font-semibold">{title}</h2>
        {kind === 'problem' && (
          <Button size="sm" appearance="ghost" onClick={() => setIsWriting(true)}>
            <Pencil className="h-4 w-4" />
            {text ? 'Edit text' : 'Add text'}
          </Button>
        )}
        <AddPhotoButton label={`Add photo: ${title}`} loading={add.isPending} onAdd={add.mutate} />
      </div>
      {text && <p className="overflow-x-auto overflow-y-hidden break-words whitespace-pre-line"><MathText text={text} /></p>}
      <PhotoList photos={photos.filter((photo) => photo.kind === kind)} onDelete={(photo) => void askDelete(photo)} />
      {isWriting && (
        <ExerciseTextModal
          exercise={exercise}
          field="problem"
          onClose={() => setIsWriting(false)}
          onSaved={(problem) => {
            onChanged?.({ problem });
            setIsWriting(false);
          }}
        />
      )}
    </section>
  );
}

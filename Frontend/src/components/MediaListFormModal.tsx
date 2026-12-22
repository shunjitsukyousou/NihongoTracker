import Spinner from './ui/Spinner';
import ModalBackdrop from './ui/ModalBackdrop';
import { useEffect, useState } from 'react';
import { IMediaList } from '../types';
import Field from './ui/Field';

export interface MediaListFormValues {
  title: string;
  description: string;
  isRanked: boolean;
  isPublic: boolean;
}

interface MediaListFormModalProps {
  open: boolean;
  list?: IMediaList | null;
  isSubmitting?: boolean;
  onClose: () => void;
  onSubmit: (values: MediaListFormValues) => void;
}

const TITLE_MAX_LENGTH = 100;
const DESCRIPTION_MAX_LENGTH = 2000;

function MediaListFormModal({
  open,
  list,
  isSubmitting = false,
  onClose,
  onSubmit,
}: MediaListFormModalProps) {
  const [values, setValues] = useState<MediaListFormValues>({
    title: '',
    description: '',
    isRanked: false,
    isPublic: true,
  });

  useEffect(() => {
    if (!open) return;
    setValues({
      title: list?.title ?? '',
      description: list?.description ?? '',
      isRanked: list?.isRanked ?? false,
      isPublic: list?.isPublic ?? true,
    });
  }, [open, list]);

  if (!open) return null;

  const trimmedTitle = values.title.trim();

  return (
    <div className="modal modal-bottom sm:modal-middle modal-open">
      <div className="modal-box">
        <h3 className="font-bold text-lg mb-4">
          {list ? 'Edit list' : 'Create list'}
        </h3>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!trimmedTitle) return;
            onSubmit({ ...values, title: trimmedTitle });
          }}
          className="flex flex-col gap-4"
        >
          <Field
            label="Title"
            aside={`${values.title.length}/${TITLE_MAX_LENGTH}`}
          >
            <input
              id="media-list-title"
              className="input w-full"
              value={values.title}
              maxLength={TITLE_MAX_LENGTH}
              placeholder="Best VNs for beginners"
              onChange={(e) =>
                setValues((prev) => ({ ...prev, title: e.target.value }))
              }
            />
          </Field>

          <Field
            label="Description"
            aside={`${values.description.length}/${DESCRIPTION_MAX_LENGTH}`}
          >
            <textarea
              id="media-list-description"
              className="textarea w-full"
              rows={4}
              value={values.description}
              maxLength={DESCRIPTION_MAX_LENGTH}
              placeholder="What is this list about?"
              onChange={(e) =>
                setValues((prev) => ({ ...prev, description: e.target.value }))
              }
            />
          </Field>

          <label className="label cursor-pointer justify-start gap-3">
            <input
              type="checkbox"
              className="toggle toggle-primary"
              checked={values.isRanked}
              onChange={(e) =>
                setValues((prev) => ({ ...prev, isRanked: e.target.checked }))
              }
            />
            <span>Ranked list: show numbered positions</span>
          </label>

          <label className="label cursor-pointer justify-start gap-3">
            <input
              type="checkbox"
              className="toggle toggle-primary"
              checked={values.isPublic}
              onChange={(e) =>
                setValues((prev) => ({ ...prev, isPublic: e.target.checked }))
              }
            />
            <span>Public: anyone can see this list</span>
          </label>

          <div className="modal-action">
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              Cancel
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={!trimmedTitle || isSubmitting}
            >
              {isSubmitting && (
                <Spinner size="xs" />
              )}
              {list ? 'Save' : 'Create'}
            </button>
          </div>
        </form>
      </div>
      <ModalBackdrop onClose={onClose} />
    </div>
  );
}

export default MediaListFormModal;

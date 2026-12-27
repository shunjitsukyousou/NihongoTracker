import Spinner from './ui/Spinner';
import ModalBackdrop from './ui/ModalBackdrop';
import { useEffect, useState } from 'react';
import { IListFilter, IMediaList } from '../types';
import { readDraft, toDraft } from '../utils/listFilter';
import ListFilterFields from './lists/ListFilterFields';
import Field from './ui/Field';

export interface MediaListFormValues {
  title: string;
  description: string;
  isRanked: boolean;
  isPublic: boolean;
  /** Set for a list that fills itself. */
  filter?: IListFilter;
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

  const [fillsItself, setFillsItself] = useState(false);
  const [draft, setDraft] = useState(() => toDraft());
  const [filterError, setFilterError] = useState('');

  useEffect(() => {
    if (!open) return;
    setFillsItself(Boolean(list?.filter));
    setDraft(toDraft(list?.filter));
    setFilterError('');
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
            const read = fillsItself ? readDraft(draft) : null;
            if (read && 'error' in read) {
              setFilterError(read.error);
              return;
            }
            onSubmit({ ...values, title: trimmedTitle, filter: read?.filter });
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

          {!list && (
            <div className="join w-full" role="group" aria-label="Titles of the list">
              {[false, true].map((fills) => (
                <button
                  key={String(fills)}
                  type="button"
                  aria-pressed={fillsItself === fills}
                  className={fillsItself === fills ? 'join-item btn btn-primary btn-sm flex-1' : 'join-item btn btn-outline btn-sm flex-1'}
                  onClick={() => setFillsItself(fills)}
                >
                  {fills ? 'Fill it by a filter' : 'Choose the titles'}
                </button>
              ))}
            </div>
          )}

          {fillsItself && (
            <ListFilterFields
              draft={draft}
              error={filterError}
              onChange={(next) => {
                setDraft(next);
                setFilterError('');
              }}
            />
          )}

          {!fillsItself && <label className="label cursor-pointer justify-start gap-3">
            <input
              type="checkbox"
              className="toggle toggle-primary"
              checked={values.isRanked}
              onChange={(e) =>
                setValues((prev) => ({ ...prev, isRanked: e.target.checked }))
              }
            />
            <span>Ranked list: show numbered positions</span>
          </label>}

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

import { useState } from 'react';
import { Check } from 'lucide-react';
import { updateStemTopicFn } from '../../api/stemApi';
import Button from '../../components/ui/Button';
import Field from '../../components/ui/Field';
import Modal from '../../components/ui/Modal';
import { getApiErrorMessage } from '../../utils/apiError';
import { useStemChange } from '../queries';
import type { StemTopic } from '../types';

/** The colors of the first subjects, and more in the same style. */
const COLORS = [
  '#3b82f6', '#06b6d4', '#14b8a6', '#22c55e', '#84cc16', '#eab308',
  '#f97316', '#ef4444', '#ec4899', '#a855f7', '#6366f1', '#64748b',
];

export default function TopicEditModal({ topic, onClose }: { topic: StemTopic; onClose: () => void }) {
  const [name, setName] = useState(topic.name);
  const [color, setColor] = useState(topic.color);
  const save = useStemChange(
    () => updateStemTopicFn(topic._id, { name, color }),
    { showsError: true, onSuccess: onClose },
  );
  const isSubject = !topic.parents.length;
  const isCustom = Boolean(color) && !COLORS.includes(color!);

  return (
    <Modal
      open
      onClose={onClose}
      title={isSubject ? 'Edit subject' : 'Edit topic'}
      size="sm"
      actions={
        <>
          <Button appearance="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="stem-topic-form" variant="primary" loading={save.isPending}>
            Save
          </Button>
        </>
      }
    >
      <form
        id="stem-topic-form"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          save.mutate(undefined);
        }}
      >
        <Field label="Name" required error={save.error ? getApiErrorMessage(save.error) : undefined}>
          {(id) => (
            <input
              id={id}
              className="input w-full focus:input-primary"
              value={name}
              maxLength={120}
              onChange={(event) => setName(event.target.value)}
            />
          )}
        </Field>
        <Field label="Color">
          {!isSubject && (
            <label className="mb-2 flex cursor-pointer items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="checkbox checkbox-sm checkbox-primary"
                checked={!color}
                onChange={(event) => setColor(event.target.checked ? null : COLORS[0])}
              />
              Same as the topic above
            </label>
          )}
          {(isSubject || color) && (
            <div className="flex flex-wrap items-center gap-2">
              {COLORS.map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-label={`Color ${value}`}
                  aria-pressed={color === value}
                  onClick={() => setColor(value)}
                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  style={{ backgroundColor: value }}
                >
                  {color === value && <Check className="h-4 w-4" aria-hidden="true" />}
                </button>
              ))}
              <label
                className={
                  isCustom
                    ? 'flex cursor-pointer items-center gap-2 rounded-field border border-primary px-2 py-1 text-sm'
                    : 'flex cursor-pointer items-center gap-2 rounded-field border border-base-300 px-2 py-1 text-sm'
                }
              >
                <input
                  type="color"
                  className="h-6 w-6 cursor-pointer"
                  value={color ?? COLORS[0]}
                  onChange={(event) => setColor(event.target.value)}
                />
                Other
              </label>
            </div>
          )}
        </Field>
      </form>
    </Modal>
  );
}

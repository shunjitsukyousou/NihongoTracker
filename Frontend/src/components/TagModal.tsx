import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { toast } from 'react-toastify';
import Button from './ui/Button';
import Field from './ui/Field';
import Modal from './ui/Modal';

const DEFAULT_COLOR = '#3b82f6';

interface TagModalProps {
  /** The tag to edit. Without it, the modal creates a tag. */
  tag?: { name: string; color: string };
  submitLabel: string;
  pending: boolean;
  onSubmit: (tag: { name: string; color: string }) => void;
  onClose: () => void;
}

/** The form of a tag. Mount it to open it, so each opening starts with fresh values. */
export default function TagModal({ tag, submitLabel, pending, onSubmit, onClose }: TagModalProps) {
  const [name, setName] = useState(tag?.name ?? '');
  const [color, setColor] = useState(tag?.color ?? DEFAULT_COLOR);
  const nameRef = useRef<HTMLInputElement>(null);

  // The dialog gives the focus to its close button when it opens.
  useEffect(() => nameRef.current?.focus(), []);

  const submit = () => {
    if (!name.trim()) {
      toast.error('Tag name is required');
      return;
    }
    onSubmit({ name: name.trim(), color });
  };

  // The tag selector is inside other forms, and a form cannot contain a form.
  return createPortal(
    <Modal
      open
      onClose={onClose}
      title={tag ? 'Edit Tag' : 'Create New Tag'}
      actions={
        <>
          <Button appearance="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" loading={pending} onClick={submit}>
            {submitLabel}
          </Button>
        </>
      }
    >
      <Field label="Tag Name" className="mb-4">
        <input
          ref={nameRef}
          type="text"
          className="input"
          placeholder="e.g., Study, Fun, Practice"
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={30}
        />
      </Field>
      <Field label="Tag Color">
        <div className="flex flex-col items-center gap-3">
          <div
            className="badge badge-lg"
            style={{ backgroundColor: `${color}20`, border: `2px solid ${color}`, color }}
          >
            {name || 'Preview'}
          </div>
          <input
            type="color"
            className="h-10 w-20 cursor-pointer surface"
            aria-label="Pick a color"
            value={color}
            onChange={(event) => setColor(event.target.value)}
          />
          <input
            type="text"
            className="input input-sm w-full text-center"
            value={color}
            onChange={(event) => setColor(event.target.value)}
            placeholder={DEFAULT_COLOR}
          />
        </div>
      </Field>
    </Modal>,
    document.body
  );
}

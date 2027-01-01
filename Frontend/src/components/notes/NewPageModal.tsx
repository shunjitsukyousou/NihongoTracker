import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { addNotePageFn, type INoteCategory } from '../../api/notesApi';
import { getApiErrorMessage } from '../../utils/apiError';
import type { Notebook } from '../../utils/notebooks';
import Button from '../ui/Button';
import DropdownSelect from '../ui/DropdownSelect';
import Field from '../ui/Field';
import Modal from '../ui/Modal';

/** Makes a page and opens it in its form. */
export default function NewPageModal({ notebook, categories, category: first, onClose }: {
  notebook: Notebook;
  categories: INoteCategory[];
  /** The category that the list shows now. */
  category: string | null;
  onClose: () => void;
}) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [category, setCategory] = useState(categories.find(({ id }) => id === first)?.id ?? categories[0]?.id ?? '');
  const add = useMutation({
    mutationFn: () => addNotePageFn(notebook, { name, category }),
    onSuccess: (page) => {
      void queryClient.invalidateQueries({ queryKey: ['notes'] });
      navigate(`/notes/${page._id}`, { state: { isNew: true } });
    },
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    add.mutate();
  };
  return (
    <Modal open onClose={onClose} title="New page">
      <form onSubmit={submit}>
        <Field label="Name" error={add.error ? getApiErrorMessage(add.error) : undefined}>
          {(id) => <input id={id} className="input w-full focus:input-primary" maxLength={200} autoFocus value={name} onChange={(event) => setName(event.target.value)} />}
        </Field>
        <Field label="Category">
          {(id) => (
            <DropdownSelect id={id} className="select w-full" value={category} onChange={(event) => setCategory(event.target.value)}>
              {categories.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              <option value="">No category</option>
            </DropdownSelect>
          )}
        </Field>
        <div className="flex justify-end gap-2 pt-4">
          <Button appearance="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" loading={add.isPending}>Make page</Button>
        </div>
      </form>
    </Modal>
  );
}

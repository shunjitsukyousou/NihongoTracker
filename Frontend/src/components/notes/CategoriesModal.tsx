import { useState, type FormEvent } from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import type { INoteCategory } from '../../api/notesApi';
import { NOTE_COLORS, nextNoteColor, noteColor } from '../../constants/noteColors';
import { useNotebookChange } from '../../hooks/useNotebook';
import { confirmDialog } from '../../utils/confirmDialog';
import type { Notebook } from '../../utils/notebooks';
import { plural } from '../../utils/plural';
import Button from '../ui/Button';
import DropdownSelect from '../ui/DropdownSelect';
import Modal from '../ui/Modal';

/** A new category has no ID until the server gives it one. */
type Draft = Omit<INoteCategory, 'id'> & { id?: string; key: string };

/** Edits the categories of one title. */
export default function CategoriesModal({ notebook, categories, counts, onClose }: {
  notebook: Notebook;
  categories: INoteCategory[];
  /** The number of pages of each category. */
  counts: Map<string, number>;
  onClose: () => void;
}) {
  const [first] = useState<Draft[]>(() => categories.map((category) => ({ ...category, key: category.id })));
  const [items, setItems] = useState(first);
  const [error, setError] = useState('');
  const save = useNotebookChange(notebook);
  const change = (key: string, changes: Partial<Draft>) =>
    setItems((current) => current.map((item) => (item.key === key ? { ...item, ...changes } : item)));
  const move = (index: number, step: number) =>
    setItems((current) => {
      const next = [...current];
      [next[index], next[index + step]] = [next[index + step], next[index]];
      return next;
    });
  const isDirty = items !== first && JSON.stringify(items) !== JSON.stringify(first);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (items.some((item) => !item.name.trim())) return setError('Give each category a name');
    const sent = items.map(({ id, name, color }) => ({ id, name: name.trim(), color }));
    save.mutate({ categories: sent }, { onSuccess: onClose });
  };
  const close = async () => {
    if (save.isPending) return;
    if (!isDirty || (await confirmDialog('Discard your changes?', { destructive: true, confirmLabel: 'Discard' }))) onClose();
  };
  const removed = first.filter((item) => !items.some((other) => other.key === item.key)).reduce((sum, item) => sum + (counts.get(item.key) ?? 0), 0);
  return (
    <Modal open onClose={() => void close()} title="Categories">
      <form onSubmit={submit} className="space-y-3">
        <ul className="space-y-2">
          {items.map((item, index) => (
            <li key={item.key} className="flex flex-wrap items-center gap-1 sm:flex-nowrap">
              <span className={`size-3 shrink-0 rounded-sm ${noteColor(item.color).dot}`} aria-hidden="true" />
              <input
                aria-label={`Name of category ${index + 1}`}
                className="input input-sm mx-1 min-w-0 flex-1 basis-3/4 sm:basis-0 focus:input-primary"
                maxLength={60}
                value={item.name}
                onChange={(event) => change(item.key, { name: event.target.value })}
              />
              <DropdownSelect
                aria-label={`Color of ${item.name || 'the category'}`}
                className="select select-sm mr-auto w-24"
                value={item.color}
                onChange={(event) => change(item.key, { color: event.target.value })}
              >
                {NOTE_COLORS.map(({ value, label }) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </DropdownSelect>
              <Button size="sm" appearance="ghost" shape="square" disabled={index === 0} aria-label={`Move ${item.name} up`} onClick={() => move(index, -1)}>
                <ArrowUp className="h-4 w-4" />
              </Button>
              <Button size="sm" appearance="ghost" shape="square" disabled={index === items.length - 1} aria-label={`Move ${item.name} down`} onClick={() => move(index, 1)}>
                <ArrowDown className="h-4 w-4" />
              </Button>
              <Button size="sm" appearance="ghost" shape="square" aria-label={`Delete ${item.name}`} onClick={() => setItems((current) => current.filter((other) => other.key !== item.key))}>
                <Trash2 className="h-4 w-4" />
              </Button>
            </li>
          ))}
        </ul>
        <Button
          size="sm"
          onClick={() => setItems((current) => [...current, { key: `new-${Date.now()}-${current.length}`, name: '', color: nextNoteColor(current.map((item) => item.color)) }])}
        >
          <Plus className="h-4 w-4" />
          Add category
        </Button>
        {removed > 0 && <p className="text-sm text-base-content/70">{`${removed} ${plural(removed, 'page stays', 'pages stay')}, without a category.`}</p>}
        {error && <p role="alert" className="text-sm text-error">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button appearance="ghost" onClick={() => void close()}>Cancel</Button>
          <Button type="submit" variant="primary" loading={save.isPending}>Save</Button>
        </div>
      </form>
    </Modal>
  );
}

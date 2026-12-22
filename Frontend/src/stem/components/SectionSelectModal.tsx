import { useState } from 'react';
import Button from '../../components/ui/Button';
import Modal from '../../components/ui/Modal';
import type { StemSection } from '../types';
import SelectRow from './SelectRow';

/** Selects sections of a resource in book order. */
export default function SectionSelectModal({
  sections,
  selected,
  onSelect,
  onClose,
}: {
  sections: StemSection[];
  selected: string[];
  onSelect: (sections: string[]) => void;
  onClose: () => void;
}) {
  const [checked, setChecked] = useState(selected);
  return (
    <Modal
      open
      onClose={onClose}
      title="Sections"
      actions={
        <>
          <Button appearance="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            onClick={() => onSelect(sections.map((section) => section._id).filter((id) => checked.includes(id)))}
          >
            Select
          </Button>
        </>
      }
    >
      <ul className="max-h-[50dvh] space-y-0.5 overflow-y-auto">
        {sections.map(({ _id: id, name, parent }) => (
          <li key={id}>
            <SelectRow
              name={name}
              depth={parent ? 1 : 0}
              checked={checked.includes(id)}
              onPress={() =>
                setChecked((ids) => (ids.includes(id) ? ids.filter((other) => other !== id) : [...ids, id]))
              }
            />
          </li>
        ))}
      </ul>
    </Modal>
  );
}

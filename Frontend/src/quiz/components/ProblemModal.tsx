import { useState } from 'react';
import Button from '../../components/ui/Button';
import Field from '../../components/ui/Field';
import Modal from '../../components/ui/Modal';

interface ProblemModalProps {
  onClose: () => void;
  onSave: (text: string) => void;
}

/** Reports a question as wrong, with an optional text. */
export default function ProblemModal({ onClose, onSave }: ProblemModalProps) {
  const [text, setText] = useState('');
  return (
    <Modal
      open
      title="Wrong question"
      onClose={onClose}
      actions={
        <>
          <Button appearance="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={() => onSave(text.trim())}>Report</Button>
        </>
      }
    >
      <Field label="What is wrong?" aside="Optional" hint="Your answer no longer counts. The question waits in the tab Reports.">
        {(field) => (
          <textarea
            id={field}
            rows={3}
            maxLength={600}
            className="textarea w-full focus:textarea-primary"
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
        )}
      </Field>
    </Modal>
  );
}

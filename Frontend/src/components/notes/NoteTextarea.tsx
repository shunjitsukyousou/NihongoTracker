import { useRef } from 'react';
import { STEM_NOTEBOOK, type Notebook } from '../../utils/notebooks';
import MentionAutocomplete from '../mentions/MentionAutocomplete';

interface NoteTextareaProps {
  id: string;
  rows: number;
  value: string;
  onChange: (value: string) => void;
  /** Without it, the notebook of STEM. */
  notebook?: Notebook;
  maxLength?: number;
}

/** A field for a note, which suggests pages and topics after @ and [[. */
export default function NoteTextarea({ id, rows, value, onChange, notebook = STEM_NOTEBOOK, maxLength }: NoteTextareaProps) {
  const ref = useRef<HTMLTextAreaElement>(null);
  return (
    <>
      <textarea
        ref={ref}
        id={id}
        rows={rows}
        maxLength={maxLength}
        className="textarea w-full focus:textarea-primary"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
      <MentionAutocomplete textareaRef={ref} onChange={onChange} maxLength={maxLength} notebook={notebook} hasWorks={notebook.type !== 'stem'} />
    </>
  );
}

import { useState } from 'react';
import Button from '../../components/ui/Button';
import DropdownSelect from '../../components/ui/DropdownSelect';
import Field from '../../components/ui/Field';
import { readExerciseLine } from '../exerciseLine';
import { addLine, type FormData, type LogForm } from '../logForm';

/** Adds the exercises of a line such as "1 to 20, wrong: 4, 7" to the log. */
export default function ExerciseLineInput({ form, data, onChange }: { form: LogForm; data: FormData; onChange: (change: (form: LogForm) => LogForm) => void }) {
  const [line, setLine] = useState('');
  const [error, setError] = useState<string>();
  const [chosen, setChosen] = useState<string | null>(null);
  const sections = (data.resource?.sections ?? []).filter((section) => form.sections.includes(section._id));
  const section = sections.find((other) => other._id === chosen) ?? sections[0];

  const add = () => {
    const read = readExerciseLine(line);
    if ('error' in read) return setError(read.error);
    const next = addLine(form, read, section?._id ?? null, data);
    if ('error' in next) return setError(next.error);
    onChange(() => next);
    setLine('');
    setError(undefined);
  };

  return (
    <Field label="Exercises in one line" error={error}>
      {(id) => (
        <div className="flex flex-wrap items-center gap-2">
          <input
            id={id}
            className="input min-w-0 flex-1 basis-60 focus:input-primary"
            placeholder="1 to 20, wrong: 4, 7, 13"
            value={line}
            onChange={(event) => {
              setLine(event.target.value);
              setError(undefined);
            }}
            onKeyDown={(event) => {
              if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
              event.preventDefault();
              add();
            }}
          />
          {sections.length > 1 && (
            <DropdownSelect
              aria-label="Section of the line"
              className="max-w-56"
              value={section._id}
              onChange={(event) => setChosen(event.target.value)}
            >
              {sections.map((other) => (
                <option key={other._id} value={other._id}>
                  {other.name}
                </option>
              ))}
            </DropdownSelect>
          )}
          <Button onClick={add}>Add</Button>
        </div>
      )}
    </Field>
  );
}

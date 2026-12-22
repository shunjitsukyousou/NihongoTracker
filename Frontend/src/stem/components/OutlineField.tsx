import Field from '../../components/ui/Field';
import { plural } from '../../utils/plural';
import { readOutline } from '../outline';

/** A table of contents with a preview of its two levels. */
export default function OutlineField({
  label,
  optional = false,
  value,
  error,
  onChange,
}: {
  label: string;
  optional?: boolean;
  value: string;
  error?: string;
  onChange: (value: string) => void;
}) {
  const chapters = readOutline(value);
  const count = chapters.reduce((sum, chapter) => sum + 1 + chapter.sections.length, 0);
  return (
    <Field
      label={label}
      aside={optional ? 'Optional' : undefined}
      hint="One section on each line. Indent a line to put it in the chapter above."
      error={error}
    >
      {(id) => (
        <div className="grid gap-3 sm:grid-cols-2">
          <textarea
            id={id}
            rows={8}
            className="textarea w-full placeholder:whitespace-pre focus:textarea-primary"
            placeholder={'1 Sums\n  1.1 Notation\n  1.2 Recurrences\n2 Integer functions'}
            value={value}
            onChange={(event) => onChange(event.target.value)}
          />
          <div className="surface-muted max-h-60 min-h-20 overflow-y-auto p-3 text-sm">
            {count ? (
              <>
                <p className="mb-2 text-xs text-base-content/70">
                  {count} {plural(count, 'section', 'sections')}
                </p>
                <ul className="space-y-1">
                  {chapters.map((chapter, index) => (
                    <li key={index}>
                      <span className="font-medium break-words">{chapter.name}</span>
                      {chapter.sections.length > 0 && (
                        <ul className="pl-4">
                          {chapter.sections.map((name, position) => (
                            <li key={position} className="break-words">
                              {name}
                            </li>
                          ))}
                        </ul>
                      )}
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p className="text-base-content/70">Preview</p>
            )}
          </div>
        </div>
      )}
    </Field>
  );
}

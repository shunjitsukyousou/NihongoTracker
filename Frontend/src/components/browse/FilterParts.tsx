import { useState } from 'react';
import { readYear } from '../../utils/browseFilters';

/** Buttons for a few values. The page decides if more than one can be on. */
export function Choices<T extends string>({
  labels,
  chosen,
  onToggle,
}: {
  labels: Record<T, string>;
  chosen: T[];
  onToggle: (value: T) => void;
}) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {(Object.keys(labels) as T[]).map((value) => (
        <button
          key={value}
          type="button"
          className={chosen.includes(value) ? 'btn btn-primary btn-sm' : 'btn btn-outline btn-sm'}
          aria-pressed={chosen.includes(value)}
          onClick={() => onToggle(value)}
        >
          {labels[value]}
        </button>
      ))}
    </div>
  );
}

/** Writes a year only when it is complete, so the titles do not change with each digit. */
function YearInput({ label, placeholder, year, onChange }: {
  label: string;
  placeholder: string;
  year?: number;
  onChange: (year?: number) => void;
}) {
  const [text, setText] = useState(year ? String(year) : '');
  const [shownYear, setShownYear] = useState(year);
  if (year !== shownYear) {
    setShownYear(year);
    if (readYear(text) !== year) setText(year ? String(year) : '');
  }
  return (
    <input
      type="text"
      inputMode="numeric"
      maxLength={4}
      className="input input-sm min-w-0 flex-1 focus:input-primary"
      aria-label={label}
      placeholder={placeholder}
      value={text}
      onChange={(event) => {
        const next = event.target.value.replace(/\D/g, '');
        setText(next);
        if (readYear(next) !== year) onChange(readYear(next));
      }}
    />
  );
}

export function YearRange({ from, to, onChange }: {
  from?: number;
  to?: number;
  onChange: (years: { from?: number; to?: number }) => void;
}) {
  return (
    <div className="flex items-center gap-2 text-sm">
      <YearInput label="From year" placeholder="From" year={from} onChange={(year) => onChange({ from: year, to })} />
      to
      <YearInput label="To year" placeholder="Now" year={to} onChange={(year) => onChange({ from, to: year })} />
    </div>
  );
}

import { useState } from 'react';
import type { VnValueKind } from '../../api/browseApi';
import {
  AGE_LABELS,
  LENGTH_LABELS,
  LEVEL_LABELS,
  readYear,
  VOICING_LABELS,
  withToggled,
  withValue,
  type VnFilters,
} from '../../utils/vnFilters';
import FilterSection from './FilterSection';
import ValueFilter from './ValueFilter';

const VALUE_SECTIONS: { kind: VnValueKind; title: string; label: string }[] = [
  { kind: 'developers', title: 'Developer', label: 'Find a developer' },
  { kind: 'writers', title: 'Writer', label: 'Find a writer' },
  { kind: 'traits', title: 'Character traits', label: 'Find a trait' },
];

function Choices<T extends string>({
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

interface VnFilterPanelProps {
  filters: VnFilters;
  /** Jiten has a difficulty only for Japanese titles. */
  hasDifficulty: boolean;
  onChange: (filters: VnFilters) => void;
}

export default function VnFilterPanel({ filters, hasDifficulty, onChange }: VnFilterPanelProps) {
  const values = (kind: VnValueKind, label: string) => (
    <ValueFilter
      kind={kind}
      label={label}
      chosen={filters.values[kind]}
      age={filters.age}
      onChange={(value, isWanted) => onChange(withValue(filters, kind, value, isWanted))}
    />
  );
  return (
    <div className="surface px-4 py-1">
      <FilterSection title="VNDB tags" startsOpen>
        {values('tags', 'Find a tag')}
      </FilterSection>
      <FilterSection title="Length" startsOpen>
        <Choices
          labels={LENGTH_LABELS}
          chosen={filters.lengths}
          onToggle={(length) => onChange({ ...filters, lengths: withToggled(filters.lengths, length) })}
        />
      </FilterSection>
      <FilterSection title="Voicing" startsOpen>
        <Choices
          labels={VOICING_LABELS}
          chosen={filters.voiced}
          onToggle={(voicing) => onChange({ ...filters, voiced: withToggled(filters.voiced, voicing) })}
        />
      </FilterSection>
      {hasDifficulty && (
        <FilterSection title="Difficulty (Jiten)" startsOpen>
          <Choices
            labels={LEVEL_LABELS}
            chosen={filters.levels}
            onToggle={(level) => onChange({ ...filters, levels: withToggled(filters.levels, level) })}
          />
        </FilterSection>
      )}
      <FilterSection title="Released" startsOpen>
        <div className="flex items-center gap-2 text-sm">
          <YearInput label="From year" placeholder="From" year={filters.from} onChange={(from) => onChange({ ...filters, from })} />
          to
          <YearInput label="To year" placeholder="Now" year={filters.to} onChange={(to) => onChange({ ...filters, to })} />
        </div>
      </FilterSection>
      {VALUE_SECTIONS.map(({ kind, title, label }) => (
        <FilterSection key={kind} title={title} startsOpen={filters.values[kind].length > 0}>
          {values(kind, label)}
        </FilterSection>
      ))}
      <FilterSection title="Adult content" startsOpen={Boolean(filters.age)}>
        <Choices
          labels={AGE_LABELS}
          chosen={filters.age ? [filters.age] : []}
          onToggle={(age) => onChange({ ...filters, age: filters.age === age ? undefined : age })}
        />
      </FilterSection>
    </div>
  );
}

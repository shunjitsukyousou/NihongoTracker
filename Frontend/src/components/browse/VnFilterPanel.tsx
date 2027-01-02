import { getVnOptionsFn, type VnValueKind } from '../../api/browseApi';
import { LEVEL_LABELS } from '../../constants/browse';
import { withToggled } from '../../utils/browseFilters';
import { AGE_LABELS, LENGTH_LABELS, VOICING_LABELS, withValue, type VnFilters } from '../../utils/vnFilters';
import { Choices, YearRange } from './FilterParts';
import FilterSection from './FilterSection';
import ValueFilter from './ValueFilter';

const VALUE_SECTIONS: { kind: VnValueKind; title: string; label: string }[] = [
  { kind: 'developers', title: 'Developer', label: 'Find a developer' },
  { kind: 'writers', title: 'Writer', label: 'Find a writer' },
  { kind: 'traits', title: 'Character traits', label: 'Find a trait' },
];

interface VnFilterPanelProps {
  filters: VnFilters;
  /** Jiten has a difficulty only for Japanese titles. */
  hasDifficulty: boolean;
  onChange: (filters: VnFilters) => void;
}

export default function VnFilterPanel({ filters, hasDifficulty, onChange }: VnFilterPanelProps) {
  const values = (kind: VnValueKind, label: string) => (
    <ValueFilter
      label={label}
      queryKey={['vn', kind, filters.age]}
      load={(text) => getVnOptionsFn(kind, text, filters.age)}
      chosen={filters.values[kind]}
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
        <YearRange from={filters.from} to={filters.to} onChange={(years) => onChange({ ...filters, ...years })} />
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

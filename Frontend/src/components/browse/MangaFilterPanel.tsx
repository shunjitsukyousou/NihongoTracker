import { getAnilistOptionsFn, type MangaValueKind } from '../../api/browseApi';
import { LEVEL_LABELS } from '../../constants/browse';
import { withToggled } from '../../utils/browseFilters';
import { STATUS_LABELS, VOLUME_LABELS, withMangaValue, type MangaFilters, type MangaType } from '../../utils/mangaFilters';
import { Choices, YearRange } from './FilterParts';
import FilterSection from './FilterSection';
import ValueFilter from './ValueFilter';

interface MangaFilterPanelProps {
  type: MangaType;
  filters: MangaFilters;
  /** Jiten has a difficulty only for Japanese titles. */
  hasDifficulty: boolean;
  onChange: (filters: MangaFilters) => void;
}

export default function MangaFilterPanel({ type, filters, hasDifficulty, onChange }: MangaFilterPanelProps) {
  const values = (kind: MangaValueKind, label: string) => (
    <ValueFilter
      label={label}
      queryKey={[type, kind, filters.isAdult]}
      load={(text) => getAnilistOptionsFn(type, kind === 'tags' ? 'tags' : 'makers', text, filters)}
      chosen={filters.values[kind]}
      onChange={(value, isWanted) => onChange(withMangaValue(filters, kind, value, isWanted))}
    />
  );
  return (
    <div className="surface px-4 py-1">
      <FilterSection title="Genres and tags" startsOpen>
        {values('tags', 'Find a genre or tag')}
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
      <FilterSection title="Status" startsOpen>
        <Choices
          labels={STATUS_LABELS}
          chosen={filters.statuses}
          onToggle={(status) => onChange({ ...filters, statuses: withToggled(filters.statuses, status) })}
        />
      </FilterSection>
      <FilterSection title="Volumes" startsOpen>
        <Choices
          labels={VOLUME_LABELS}
          chosen={filters.volumes}
          onToggle={(volumes) => onChange({ ...filters, volumes: withToggled(filters.volumes, volumes) })}
        />
        {filters.volumes.length > 0 && (
          <p className="mt-2 text-xs text-base-content/70">AniList counts the volumes only of finished titles.</p>
        )}
      </FilterSection>
      <FilterSection title="Released" startsOpen>
        <YearRange from={filters.from} to={filters.to} onChange={(years) => onChange({ ...filters, ...years })} />
      </FilterSection>
      <FilterSection title="Author" startsOpen={filters.values.authors.length > 0}>
        {values('authors', 'Find an author')}
      </FilterSection>
      <label className="flex cursor-pointer items-center justify-between py-3.5 text-sm font-semibold">
        Adult titles only
        <input
          type="checkbox"
          className="toggle toggle-primary toggle-sm"
          checked={filters.isAdult}
          onChange={(event) => onChange({ ...filters, isAdult: event.target.checked })}
        />
      </label>
    </div>
  );
}

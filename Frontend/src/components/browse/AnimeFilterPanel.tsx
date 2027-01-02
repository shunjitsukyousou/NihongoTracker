import { getAnilistOptionsFn, type AnimeValueKind } from '../../api/browseApi';
import { LEVEL_LABELS } from '../../constants/browse';
import {
  EPISODE_LABELS,
  FORMAT_LABELS,
  SEASON_LABELS,
  SOURCE_LABELS,
  withAnimeValue,
  type AnimeFilters,
} from '../../utils/animeFilters';
import { withToggled } from '../../utils/browseFilters';
import { Choices, YearRange } from './FilterParts';
import FilterSection from './FilterSection';
import ValueFilter from './ValueFilter';

interface AnimeFilterPanelProps {
  filters: AnimeFilters;
  /** Jiten has a difficulty only for Japanese titles. */
  hasDifficulty: boolean;
  onChange: (filters: AnimeFilters) => void;
}

export default function AnimeFilterPanel({ filters, hasDifficulty, onChange }: AnimeFilterPanelProps) {
  const values = (kind: AnimeValueKind, label: string) => (
    <ValueFilter
      label={label}
      queryKey={['anime', kind, filters.isAdult]}
      load={(text) => getAnilistOptionsFn('anime', kind === 'tags' ? 'tags' : 'makers', text, filters)}
      chosen={filters.values[kind]}
      onChange={(value, isWanted) => onChange(withAnimeValue(filters, kind, value, isWanted))}
    />
  );
  return (
    <div className="surface px-4 py-1">
      <FilterSection title="Genres and tags" startsOpen>
        {values('tags', 'Find a genre or tag')}
      </FilterSection>
      <FilterSection title="Format" startsOpen>
        <Choices
          labels={FORMAT_LABELS}
          chosen={filters.formats}
          onToggle={(format) => onChange({ ...filters, formats: withToggled(filters.formats, format) })}
        />
      </FilterSection>
      <FilterSection title="Episodes" startsOpen>
        <Choices
          labels={EPISODE_LABELS}
          chosen={filters.episodes}
          onToggle={(episodes) => onChange({ ...filters, episodes: withToggled(filters.episodes, episodes) })}
        />
      </FilterSection>
      <FilterSection title="Season" startsOpen>
        <Choices
          labels={SEASON_LABELS}
          chosen={filters.season ? [filters.season] : []}
          onToggle={(season) => onChange({ ...filters, season: filters.season === season ? undefined : season })}
        />
      </FilterSection>
      <FilterSection title="Released" startsOpen>
        <YearRange from={filters.from} to={filters.to} onChange={(years) => onChange({ ...filters, ...years })} />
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
      <FilterSection title="Adapted from" startsOpen={filters.sources.length > 0}>
        <Choices
          labels={SOURCE_LABELS}
          chosen={filters.sources}
          onToggle={(source) => onChange({ ...filters, sources: withToggled(filters.sources, source) })}
        />
      </FilterSection>
      <FilterSection title="Studio" startsOpen={filters.values.studios.length > 0}>
        {values('studios', 'Find a studio')}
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

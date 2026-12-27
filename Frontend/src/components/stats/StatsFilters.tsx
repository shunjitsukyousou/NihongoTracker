import { getMediaTypeColor } from '../../constants/mediaColors';
import { getLogTypeLabel } from '../../utils/logTypes';
import { countFilters, NO_FILTERS, type StatsFilterValues } from '../../utils/statsFilters';
import { STATS_TYPES } from '../../utils/statsReport';
import TagFilter from '../TagFilter';
import Button from '../ui/Button';

interface StatsFiltersProps {
  values: StatsFilterValues;
  onChange: (values: StatsFilterValues) => void;
  username: string;
  /** The timeline uses only the types. */
  onlyTypes: boolean;
  /** The genres have no daily average. */
  hasAverage: boolean;
}

export default function StatsFilters({ values, onChange, username, onlyTypes, hasAverage }: StatsFiltersProps) {
  const { types, includedTags, excludedTags, onlyImmersedDays } = values;
  const change = (fields: Partial<StatsFilterValues>) => onChange({ ...values, ...fields });
  const toggle = (type: string) => {
    if (!types.includes(type)) return change({ types: STATS_TYPES.filter((other) => other === type || types.includes(other)) });
    // The first press on one of all types selects this type alone.
    if (types.length === STATS_TYPES.length) return change({ types: [type] });
    const rest = types.filter((other) => other !== type);
    change({ types: rest.length ? rest : [...STATS_TYPES] });
  };
  return (
    <section className="surface space-y-4 p-4" aria-label="Filters">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Types">
        {STATS_TYPES.map((type) => {
          const chosen = types.includes(type);
          return (
            <button
              key={type}
              type="button"
              aria-pressed={chosen}
              className={chosen ? 'btn btn-active btn-sm' : 'btn btn-ghost btn-sm text-base-content/70'}
              onClick={() => toggle(type)}
            >
              <span
                className={chosen ? 'h-2.5 w-2.5 rounded-full' : 'h-2.5 w-2.5 rounded-full opacity-30'}
                style={{ backgroundColor: getMediaTypeColor(type) }}
                aria-hidden="true"
              />
              {getLogTypeLabel(type)}
            </button>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        {!onlyTypes && (
          <>
            <TagFilter
              includedTags={includedTags}
              excludedTags={excludedTags}
              onIncludeChange={(tags) => change({ includedTags: tags, excludedTags: excludedTags.filter((tag) => !tags.includes(tag)) })}
              onExcludeChange={(tags) => change({ excludedTags: tags, includedTags: includedTags.filter((tag) => !tags.includes(tag)) })}
              username={username}
            />
            {hasAverage && (
              <label className="flex cursor-pointer items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  className="checkbox checkbox-primary checkbox-sm"
                  checked={onlyImmersedDays}
                  onChange={(event) => change({ onlyImmersedDays: event.target.checked })}
                />
                Average of immersed days only
              </label>
            )}
          </>
        )}
        {countFilters(values) > 0 && (
          <Button size="sm" appearance="ghost" onClick={() => onChange(NO_FILTERS)}>
            Clear filters
          </Button>
        )}
      </div>
    </section>
  );
}

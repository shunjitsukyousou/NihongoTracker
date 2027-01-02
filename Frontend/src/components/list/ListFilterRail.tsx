import LanguageDot from '../LanguageDot';
import type { MenuAction } from '../ui/ActionMenu';
import type { Facet } from './listFacets';

export interface ListTool extends MenuAction {
  count?: number;
}

interface ListFilterRailProps<Key extends string> {
  facets: Facet<Key>[];
  filter: Record<Key, string>;
  onChange: (key: Key, value: string) => void;
  tools: ListTool[];
  /** The width, and the window that has a place for the filters. */
  className?: string;
}

const ROW = 'flex w-full cursor-pointer items-center gap-2.5 rounded-field px-2.5 py-1.5 text-left text-sm';

/** The filters beside the titles. They stay in the window while the titles scroll. */
export default function ListFilterRail<Key extends string>({
  facets, filter, onChange, tools, className = 'hidden w-52 lg:block',
}: ListFilterRailProps<Key>) {
  return (
    <aside
      aria-label="Filters"
      className={`follow-site-header sticky top-[calc(var(--site-header-offset)+1rem)] max-h-[calc(100dvh-var(--site-header-offset)-2rem)] shrink-0 space-y-5 overflow-y-auto ${className}`}
    >
      {facets.map(({ key, label, options }) => (
        <div key={key} role="group" aria-label={label}>
          <h2 className="mb-1 px-2.5 text-xs font-semibold text-base-content/70">{label}</h2>
          {options.map(({ value, label: name, count, icon: Icon, iconClass = '' }) => {
            const isChosen = filter[key] === value;
            return (
              <button
                key={value}
                type="button"
                aria-pressed={isChosen}
                className={`${ROW} ${isChosen ? 'bg-primary/25 font-semibold' : 'hover:bg-base-content/10'}`}
                onClick={() => onChange(key, value)}
              >
                {Icon ? (
                  <Icon className={`h-4 w-4 shrink-0 ${iconClass}`} aria-hidden="true" />
                ) : (
                  <span className="flex w-4 shrink-0 justify-center">
                    <LanguageDot code={value} />
                  </span>
                )}
                <span className="min-w-0 flex-1 truncate">{name}</span>
                <span className={`tabular-nums ${isChosen ? '' : 'text-base-content/70'}`}>{count}</span>
              </button>
            );
          })}
        </div>
      ))}
      <div className="border-t border-base-content/10 pt-3">
        {tools.map(({ label, icon: Icon, onSelect, count }) => (
          <button key={label} type="button" className={`${ROW} hover:bg-base-content/10`} onClick={onSelect}>
            <Icon className="h-4 w-4 shrink-0 text-base-content/70" aria-hidden="true" />
            <span className="flex-1">{label}</span>
            {count !== undefined && <span className="tabular-nums text-base-content/70">{count}</span>}
          </button>
        ))}
      </div>
    </aside>
  );
}

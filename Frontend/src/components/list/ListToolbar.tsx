import { Search } from 'lucide-react';
import type { IMediaDocument } from '../../types';
import { LIST_COLUMNS, nextListSort, shownColumns, type ListColumn, type ListSort } from '../../utils/listTable';
import type { TitleFilter } from '../../utils/titleFilter';
import ActionMenu, { type MenuAction } from '../ui/ActionMenu';
import { BTN } from '../ui/buttons';
import DropdownSelect from '../ui/DropdownSelect';
import type { Facet } from './listFacets';
import { LIST_VIEWS, type ListView } from './listViews';

interface ListToolbarProps {
  search: string;
  onSearch: (text: string) => void;
  media: IMediaDocument[];
  sort: ListSort;
  onSort: (sort: ListSort) => void;
  view: ListView;
  onView: (view: ListView) => void;
  facets: Facet[];
  filter: TitleFilter;
  onFilter: (change: Partial<TitleFilter>) => void;
  actions: MenuAction[];
  /** The actions that have a place beside the titles only in a wide window. */
  narrowActions: MenuAction[];
}

export default function ListToolbar({
  search, onSearch, media, sort, onSort, view, onView, facets, filter, onFilter, actions, narrowActions,
}: ListToolbarProps) {
  const columns = shownColumns(media, sort.column).filter((column) => column !== 'type' && column !== 'status');
  const sortSelect = (className: string) => (
    <DropdownSelect
      className={className}
      aria-label="Sort"
      value={sort.column}
      onChange={(event) => {
        const column = event.target.value as ListColumn;
        if (column !== sort.column) onSort(nextListSort(sort, column));
      }}
    >
      {[...new Set([...columns, sort.column])].map((column) => (
        <option key={column} value={column}>
          {LIST_COLUMNS[column].label}
        </option>
      ))}
    </DropdownSelect>
  );
  const statuses = facets.find(({ key }) => key === 'status')!;
  const types = facets.find(({ key }) => key === 'type')!;

  return (
    <div className="follow-site-header sticky top-(--site-header-offset) z-20 -mx-1 space-y-2 bg-base-200 px-1 py-3">
      <div className="flex items-center gap-2">
        <label className="input min-w-0 flex-1 focus-within:input-primary">
          <Search className="h-4 w-4 opacity-60" aria-hidden="true" />
          <input
            type="search"
            className="grow"
            aria-label="Search your list"
            placeholder="Search your list"
            value={search}
            onChange={(event) => onSearch(event.target.value)}
          />
        </label>
        <div className="hidden lg:block">{sortSelect('w-48')}</div>
        <div className="join hidden sm:flex" role="group" aria-label="View">
          {LIST_VIEWS.map(({ value, label, icon: Icon }) => (
            <button
              key={value}
              type="button"
              className={view === value ? 'join-item btn btn-primary btn-square' : 'join-item btn btn-outline btn-square'}
              aria-label={label}
              aria-pressed={view === value}
              title={label}
              onClick={() => onView(value)}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
            </button>
          ))}
        </div>
        <div className="hidden lg:block">
          <ActionMenu label="More" size="md" actions={actions} />
        </div>
        <div className="lg:hidden">
          <ActionMenu label="More" size="md" actions={[...narrowActions, ...actions]} />
        </div>
      </div>
      <div className="flex gap-1.5 overflow-x-auto pb-1 lg:hidden" role="group" aria-label="Status">
        {statuses.options.map(({ value, label, count }) => (
          <button
            key={value}
            type="button"
            className={`${filter.status === value ? BTN.actionPrimary : BTN.actionOutline} shrink-0 rounded-full`}
            aria-pressed={filter.status === value}
            onClick={() => onFilter({ status: value as TitleFilter['status'] })}
          >
            {label} <span className="font-normal tabular-nums">{count}</span>
          </button>
        ))}
      </div>
      <div className="flex gap-2 lg:hidden">
        <DropdownSelect
          className="w-full min-w-0"
          aria-label="Type"
          value={filter.type}
          onChange={(event) => onFilter({ type: event.target.value as TitleFilter['type'] })}
        >
          {types.options.map(({ value, label, count }) => (
            <option key={value} value={value}>
              {`${label} (${count})`}
            </option>
          ))}
        </DropdownSelect>
        {sortSelect('w-full min-w-0')}
      </div>
    </div>
  );
}

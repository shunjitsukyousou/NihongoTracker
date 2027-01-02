import { LayoutGrid, LayoutList, Search } from 'lucide-react';
import { LIBRARY_SORTS, type LibraryAddress, type LibrarySort } from '../../utils/library';
import type { Facet } from '../list/listFacets';
import ActionMenu, { type MenuAction } from '../ui/ActionMenu';
import DropdownSelect from '../ui/DropdownSelect';

export type LibraryFacet = Facet<'where' | 'type'>;

interface LibraryToolbarProps {
  address: LibraryAddress;
  onChange: (change: Partial<LibraryAddress>) => void;
  facets: LibraryFacet[];
  /** The actions that have a place beside the entries only in a wide window. */
  narrowActions: MenuAction[];
}

const VIEWS = [
  { isList: false, label: 'Grid', icon: LayoutGrid },
  { isList: true, label: 'List', icon: LayoutList },
];

export default function LibraryToolbar({ address, onChange, facets, narrowActions }: LibraryToolbarProps) {
  const sortSelect = (className: string) => (
    <DropdownSelect
      className={className}
      aria-label="Sort"
      value={address.sort}
      onChange={(event) => onChange({ sort: event.target.value as LibrarySort })}
    >
      {LIBRARY_SORTS.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
    </DropdownSelect>
  );
  return (
    <div className="follow-site-header sticky top-(--site-header-offset) z-20 -mx-1 space-y-2 bg-base-200 px-1 py-3">
      <div className="flex items-center gap-2">
        <label className="input min-w-0 flex-1 focus-within:input-primary">
          <Search className="h-4 w-4 opacity-60" aria-hidden="true" />
          <input
            type="search"
            className="grow"
            aria-label="Search your library"
            placeholder="Search your library"
            value={address.search}
            onChange={(event) => onChange({ search: event.target.value })}
          />
        </label>
        <div className="hidden min-[700px]:block">{sortSelect('w-40 lg:w-48')}</div>
        <div className="join hidden sm:flex" role="group" aria-label="View">
          {VIEWS.map(({ isList, label, icon: Icon }) => (
            <button
              key={label}
              type="button"
              className={address.isList === isList ? 'join-item btn btn-primary btn-square' : 'join-item btn btn-outline btn-square'}
              aria-label={label}
              aria-pressed={address.isList === isList}
              title={label}
              onClick={() => onChange({ isList })}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
            </button>
          ))}
        </div>
        <div className="min-[700px]:hidden">
          <ActionMenu label="More" size="md" actions={narrowActions} />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2 min-[700px]:hidden">
        {facets.map(({ key, label, options }) => (
          <div key={key} className={key === 'where' ? 'col-span-2' : undefined}>
            <DropdownSelect
              className="w-full min-w-0"
              aria-label={label}
              value={address[key]}
              onChange={(event) => onChange({ [key]: event.target.value })}
            >
              {options.map(({ value, label: name, count }) => (
                <option key={value} value={value}>{`${name} (${count})`}</option>
              ))}
            </DropdownSelect>
          </div>
        ))}
        {sortSelect('w-full min-w-0')}
      </div>
    </div>
  );
}

import { Search, SlidersHorizontal } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import Button from '../ui/Button';
import DropdownSelect from '../ui/DropdownSelect';

interface SearchLayoutProps<Sort extends string> {
  text: string;
  onText: (text: string) => void;
  placeholder: string;
  /** Below the field of the search. */
  hints: ReactNode;
  panel: ReactNode;
  chips: ReactNode;
  sort: Sort;
  sorts: Sort[];
  sortLabels: Record<Sort, string>;
  onSort: (sort: Sort) => void;
  /** The titles. */
  children: ReactNode;
}

/** The search of one type: a text, the filters beside the titles, and the chosen filters above them. */
export default function SearchLayout<Sort extends string>({
  text,
  onText,
  placeholder,
  hints,
  panel,
  chips,
  sort,
  sorts,
  sortLabels,
  onSort,
  children,
}: SearchLayoutProps<Sort>) {
  const [showsFilters, setShowsFilters] = useState(false);
  return (
    <div className="space-y-4">
      <label className="input input-lg w-full text-base focus-within:input-primary">
        <Search className="size-5 opacity-60" aria-hidden="true" />
        <input
          type="search"
          className="grow"
          aria-label="Search"
          placeholder={placeholder}
          maxLength={100}
          value={text}
          onChange={(event) => onText(event.target.value)}
        />
      </label>
      {hints}
      <div className="grid items-start gap-6 lg:grid-cols-[17rem_minmax(0,1fr)] lg:gap-8">
        <div>
          <Button
            block
            appearance="outline"
            className="lg:hidden"
            aria-expanded={showsFilters}
            onClick={() => setShowsFilters(!showsFilters)}
          >
            <SlidersHorizontal className="size-4" aria-hidden="true" />
            {showsFilters ? 'Hide filters' : 'Filters'}
          </Button>
          <div className={showsFilters ? 'mt-3 lg:mt-0' : 'hidden lg:block'}>{panel}</div>
        </div>
        <div className="min-w-0 space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 flex-1 basis-72">{chips}</div>
            <DropdownSelect
              className="w-44"
              aria-label="Sort"
              value={sort}
              onChange={(event) => onSort(event.target.value as Sort)}
            >
              {sorts.map((value) => (
                <option key={value} value={value}>
                  {sortLabels[value]}
                </option>
              ))}
            </DropdownSelect>
          </div>
          {children}
        </div>
      </div>
    </div>
  );
}

import { useQuery } from '@tanstack/react-query';
import { Minus, Plus } from 'lucide-react';
import { useState } from 'react';
import type { IBrowseOption } from '../../api/browseApi';
import { useDebounce } from '../../hooks/useDebounce';
import { isSameValue, type ChosenValue, type ChosenValues } from '../../utils/browseFilters';
import Button from '../ui/Button';
import QueryError from '../ui/QueryError';
import Spinner from '../ui/Spinner';
import { optionValue } from './optionValue';

const DEBOUNCE_MS = 350;
const SHOWN = 6;

interface ValueFilterProps {
  /** The name of the field. */
  label: string;
  /** The start of the key of the query. */
  queryKey: unknown[];
  /** Gives the values with a text, or the most common ones. */
  load: (text: string) => Promise<IBrowseOption[]>;
  chosen: ChosenValues;
  /** `undefined` takes the value off. */
  onChange: (value: ChosenValue, isWanted?: boolean) => void;
}

/** Chooses tags or makers: a plus wants the value, and a minus leaves out the titles that have it. */
export default function ValueFilter({ label, queryKey, load, chosen, onChange }: ValueFilterProps) {
  const [text, setText] = useState('');
  const [showsAll, setShowsAll] = useState(false);
  const query = useDebounce(text.trim(), DEBOUNCE_MS);
  const options = useQuery({
    queryKey: ['browse', 'options', ...queryKey, query],
    queryFn: () => load(query),
    staleTime: 10 * 60 * 1000,
  });
  const all = (options.data ?? []).map((option) => ({ value: optionValue(option), group: option.group, isWanted: undefined }));
  const found = all.filter(({ value }) => !chosen.some((other) => isSameValue(other.value, value)));
  const shown = query || showsAll ? found : found.slice(0, SHOWN);
  const rows = [...chosen.map(({ value, isWanted }) => ({ value, group: null, isWanted })), ...shown];

  return (
    <div className="space-y-2">
      <input
        type="search"
        className="input input-sm w-full focus:input-primary"
        aria-label={label}
        placeholder={label}
        maxLength={100}
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      {rows.length > 0 && (
        <ul className="max-h-72 space-y-1 overflow-y-auto pr-1" aria-label={label}>
          {rows.map(({ value, group, isWanted }) => (
            <li key={value.id ?? value.name} className="flex items-center gap-1 text-sm">
              <span className={isWanted === false ? 'min-w-0 flex-1 break-words text-error line-through' : 'min-w-0 flex-1 break-words'}>
                {value.name}
                {group && <span className="ml-1.5 text-xs text-base-content/70">{group}</span>}
              </span>
              <button
                type="button"
                className={isWanted === true ? 'btn btn-primary btn-sm btn-square' : 'btn btn-ghost btn-sm btn-square'}
                aria-label={`Include ${value.name}`}
                aria-pressed={isWanted === true}
                onClick={() => onChange(value, isWanted === true ? undefined : true)}
              >
                <Plus className="size-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                className={isWanted === false ? 'btn btn-error btn-sm btn-square' : 'btn btn-ghost btn-sm btn-square'}
                aria-label={`Exclude ${value.name}`}
                aria-pressed={isWanted === false}
                onClick={() => onChange(value, isWanted === false ? undefined : false)}
              >
                <Minus className="size-4" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {!query && found.length > SHOWN && (
        <Button size="xs" appearance="ghost" aria-expanded={showsAll} onClick={() => setShowsAll(!showsAll)}>
          {showsAll ? 'Show fewer' : `Show all ${found.length}`}
        </Button>
      )}
      {options.isFetching && <Spinner size="sm" />}
      {options.isError && !options.isFetching && <QueryError error={options.error} className="py-2" onRetry={() => void options.refetch()} />}
      {options.isSuccess && !options.isFetching && query && found.length === 0 && (
        <p className="text-sm text-base-content/70">Nothing has this name.</p>
      )}
    </div>
  );
}

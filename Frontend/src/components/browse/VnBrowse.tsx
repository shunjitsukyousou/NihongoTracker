import { Search, SlidersHorizontal } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { browseVnsFn } from '../../api/browseApi';
import { useSearchText } from '../../hooks/useSearchText';
import { useStatsLanguage } from '../../store/statsLanguage';
import { KEEP_SCROLL } from '../../utils/keepScroll';
import {
  hasVnFilters,
  JITEN_SORTS,
  readVnFilters,
  VN_SORT_LABELS,
  vnAddress,
  vnRequest,
  withValue,
  type VnFilters,
  type VnSort,
} from '../../utils/vnFilters';
import Button from '../ui/Button';
import DropdownSelect from '../ui/DropdownSelect';
import { BrowseResults } from './BrowseGrid';
import BrowseSections from './BrowseSections';
import VnChips from './VnChips';
import VnFilterPanel from './VnFilterPanel';
import VnHints from './VnHints';

/** Browse for visual novels. The rows of popular titles come from the catalogue, and a search asks VNDB. */
export default function VnBrowse() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [showsFilters, setShowsFilters] = useState(false);
  const language = useStatsLanguage();
  const hasDifficulty = language === undefined || language === 'ja';

  const filters = readVnFilters(searchParams);
  const change = (next: VnFilters) => setSearchParams(vnAddress(next), KEEP_SCROLL);
  const search = useSearchText(filters.q, (q) => change({ ...filters, q }));

  // The address keeps the choices of Jiten while the page shows a language without them.
  const shown: VnFilters = hasDifficulty
    ? filters
    : { ...filters, levels: [], sort: filters.sort && JITEN_SORTS.includes(filters.sort) ? undefined : filters.sort };
  const request = vnRequest(shown, language);
  const sort = shown.sort ?? (shown.q ? 'relevance' : 'popular');
  const sorts = (Object.keys(VN_SORT_LABELS) as VnSort[]).filter(
    (value) => (value !== 'relevance' || shown.q) && (hasDifficulty || !JITEN_SORTS.includes(value))
  );

  return (
    <div className="space-y-4">
      <label className="input input-lg w-full text-base focus-within:input-primary">
        <Search className="size-5 opacity-60" aria-hidden="true" />
        <input
          type="search"
          className="grow"
          aria-label="Search"
          placeholder="Title, tag, developer, or writer"
          maxLength={100}
          value={search.text}
          onChange={(event) => search.setText(event.target.value)}
        />
      </label>
      <VnHints
        filters={shown}
        onChoose={(kind, { id, name }) => {
          search.clear();
          change({ ...withValue(filters, kind, { id, name }, true), q: '' });
        }}
      />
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
          <div className={showsFilters ? 'mt-3 lg:mt-0' : 'hidden lg:block'}>
            <VnFilterPanel filters={shown} hasDifficulty={hasDifficulty} onChange={change} />
          </div>
        </div>
        <div className="min-w-0 space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 flex-1 basis-72">
              <VnChips filters={shown} onChange={change} />
            </div>
            <DropdownSelect
              className="w-44"
              aria-label="Sort"
              value={sort}
              onChange={(event) => change({ ...filters, sort: event.target.value as VnSort })}
            >
              {sorts.map((value) => (
                <option key={value} value={value}>
                  {VN_SORT_LABELS[value]}
                </option>
              ))}
            </DropdownSelect>
          </div>
          {hasVnFilters(shown) ? (
            <section aria-label="Results">
              <BrowseResults
                queryKey={['browse', 'vns', request]}
                load={(page) => browseVnsFn(request, page)}
                width="beside"
                showsCount
              />
            </section>
          ) : (
            <div className="space-y-10">
              <BrowseSections
                types={['vn']}
                voiced={shown.voiced[0] ?? 'any'}
                width="beside"
                onViewAll={(nextSort, level) =>
                  change({ ...filters, sort: nextSort as VnSort, levels: level ? [level] : [] })
                }
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

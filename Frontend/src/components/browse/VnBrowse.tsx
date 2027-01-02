import { useSearchParams } from 'react-router-dom';
import { browseVnsFn, getVnOptionsFn, type VnValueKind } from '../../api/browseApi';
import { useSearchText } from '../../hooks/useSearchText';
import { useStatsLanguage } from '../../store/statsLanguage';
import { keysOf } from '../../utils/browseFilters';
import { KEEP_SCROLL } from '../../utils/keepScroll';
import {
  hasVnFilters,
  JITEN_SORTS,
  readVnFilters,
  VN_SORT_LABELS,
  vnAddress,
  vnRequest,
  withoutVnFilters,
  withValue,
  type VnFilters,
  type VnSort,
} from '../../utils/vnFilters';
import { BrowseResults } from './BrowseGrid';
import BrowseSections from './BrowseSections';
import FilterChips from './FilterChips';
import SearchLayout from './SearchLayout';
import ValueHints from './ValueHints';
import { vnChips } from './vnChips';
import VnFilterPanel from './VnFilterPanel';

const HINTS: { kind: VnValueKind; label: string }[] = [
  { kind: 'tags', label: 'Tag' },
  { kind: 'developers', label: 'Developer' },
  { kind: 'writers', label: 'Writer' },
];

/** Browse for visual novels. The rows of popular titles come from the catalogue, and a search asks VNDB. */
export default function VnBrowse() {
  const [searchParams, setSearchParams] = useSearchParams();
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

  return (
    <SearchLayout<VnSort>
      text={search.text}
      onText={search.setText}
      placeholder="Title, tag, developer, or writer"
      hints={
        <ValueHints
          text={filters.q}
          sources={HINTS.map(({ kind, label }) => ({
            label,
            queryKey: ['vn', kind, filters.age],
            load: (text) => getVnOptionsFn(kind, text, filters.age),
            chosen: filters.values[kind],
            onChoose: (value) => {
              search.clear();
              change({ ...withValue(filters, kind, value, true), q: '' });
            },
          }))}
        />
      }
      panel={<VnFilterPanel filters={shown} hasDifficulty={hasDifficulty} onChange={change} />}
      chips={
        <FilterChips
          chips={vnChips(shown)}
          onChange={change}
          onClear={() => change({ ...withoutVnFilters(), q: filters.q, sort: filters.sort })}
        />
      }
      sort={shown.sort ?? (shown.q ? 'relevance' : 'popular')}
      sorts={keysOf(VN_SORT_LABELS).filter(
        (sort) => (sort !== 'relevance' || shown.q) && (hasDifficulty || !JITEN_SORTS.includes(sort))
      )}
      sortLabels={VN_SORT_LABELS}
      onSort={(sort) => change({ ...filters, sort })}
    >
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
            onViewAll={(sort, level) => change({ ...filters, sort, levels: level ? [level] : [] })}
          />
        </div>
      )}
    </SearchLayout>
  );
}

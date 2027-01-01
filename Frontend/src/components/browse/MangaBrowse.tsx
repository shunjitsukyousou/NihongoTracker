import { useSearchParams } from 'react-router-dom';
import { browseAnilistFn, getAnilistOptionsFn, type MangaValueKind } from '../../api/browseApi';
import { useSearchText } from '../../hooks/useSearchText';
import { useStatsLanguage } from '../../store/statsLanguage';
import {
  MANGA_JITEN_SORTS,
  MANGA_SORT_LABELS,
  mangaAddress,
  mangaRequest,
  hasMangaFilters,
  readMangaFilters,
  withMangaValue,
  withoutMangaFilters,
  type MangaFilters,
  type MangaSort,
  type MangaType,
} from '../../utils/mangaFilters';
import { keysOf } from '../../utils/browseFilters';
import { KEEP_SCROLL } from '../../utils/keepScroll';
import { mangaChips } from './mangaChips';
import MangaFilterPanel from './MangaFilterPanel';
import { BrowseResults } from './BrowseGrid';
import BrowseSections from './BrowseSections';
import FilterChips from './FilterChips';
import SearchLayout from './SearchLayout';
import ValueHints from './ValueHints';

const HINTS: { kind: MangaValueKind; label: string }[] = [
  { kind: 'tags', label: 'Tag' },
  { kind: 'authors', label: 'Author' },
];

/** Browse for manga or light novels. The rows of popular titles come from the catalogue, and a search asks AniList. */
export default function MangaBrowse({ type }: { type: MangaType }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const language = useStatsLanguage();
  const hasDifficulty = language === undefined || language === 'ja';

  const filters = readMangaFilters(searchParams);
  const change = (next: MangaFilters) => setSearchParams(mangaAddress(type, next), KEEP_SCROLL);
  const search = useSearchText(filters.q, (q) => change({ ...filters, q }));

  // The address keeps the choices of Jiten while the page shows a language without them.
  const needsJiten = filters.sort !== undefined && MANGA_JITEN_SORTS.includes(filters.sort);
  const shown: MangaFilters = hasDifficulty
    ? filters
    : { ...filters, levels: [], sort: needsJiten ? undefined : filters.sort };
  const request = mangaRequest(shown, language);

  return (
    <SearchLayout<MangaSort>
      text={search.text}
      onText={search.setText}
      placeholder="Title, genre, tag, or author"
      hints={
        <ValueHints
          text={filters.q}
          sources={HINTS.map(({ kind, label }) => ({
            label,
            // AniList allows few requests in a minute, so typing offers only the known authors.
            queryKey: ['known', type, kind, filters.isAdult],
            load: (text) => getAnilistOptionsFn(type, kind === 'tags' ? 'tags' : 'makers', text, { isAdult: filters.isAdult, isKnown: true }),
            chosen: filters.values[kind],
            onChoose: (value) => {
              search.clear();
              change({ ...withMangaValue(filters, kind, value, true), q: '' });
            },
          }))}
        />
      }
      panel={<MangaFilterPanel type={type} filters={shown} hasDifficulty={hasDifficulty} onChange={change} />}
      chips={
        <FilterChips
          chips={mangaChips(shown)}
          onChange={change}
          onClear={() => change({ ...withoutMangaFilters(), q: filters.q, sort: filters.sort })}
        />
      }
      sort={shown.sort ?? (shown.q ? 'relevance' : 'popular')}
      sorts={keysOf(MANGA_SORT_LABELS).filter(
        (sort) => (sort !== 'relevance' || shown.q) && (hasDifficulty || !MANGA_JITEN_SORTS.includes(sort))
      )}
      sortLabels={MANGA_SORT_LABELS}
      onSort={(sort) => change({ ...filters, sort })}
    >
      {hasMangaFilters(shown) ? (
        <section aria-label="Results">
          <BrowseResults
            queryKey={['browse', type, request]}
            load={(page) => browseAnilistFn(type, request, page)}
            width="beside"
            showsCount
          />
        </section>
      ) : (
        <div className="space-y-10">
          <BrowseSections
            types={[type]}
            width="beside"
            onViewAll={(sort, level) => change({ ...filters, sort, levels: level ? [level] : [] })}
          />
        </div>
      )}
    </SearchLayout>
  );
}

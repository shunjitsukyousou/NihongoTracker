import { useSearchParams } from 'react-router-dom';
import { browseAnilistFn, getAnilistOptionsFn, type AnimeValueKind } from '../../api/browseApi';
import { useSearchText } from '../../hooks/useSearchText';
import { useStatsLanguage } from '../../store/statsLanguage';
import {
  ANIME_JITEN_SORTS,
  ANIME_SORT_LABELS,
  animeAddress,
  animeRequest,
  hasAnimeFilters,
  readAnimeFilters,
  withAnimeValue,
  withoutAnimeFilters,
  type AnimeFilters,
  type AnimeSort,
} from '../../utils/animeFilters';
import { keysOf } from '../../utils/browseFilters';
import { KEEP_SCROLL } from '../../utils/keepScroll';
import { animeChips } from './animeChips';
import AnimeFilterPanel from './AnimeFilterPanel';
import { BrowseResults } from './BrowseGrid';
import BrowseSections from './BrowseSections';
import FilterChips from './FilterChips';
import SearchLayout from './SearchLayout';
import ValueHints from './ValueHints';

const HINTS: { kind: AnimeValueKind; label: string }[] = [
  { kind: 'tags', label: 'Tag' },
  { kind: 'studios', label: 'Studio' },
];

/** Browse for anime. The rows of popular titles come from the catalogue, and a search asks AniList. */
export default function AnimeBrowse() {
  const [searchParams, setSearchParams] = useSearchParams();
  const language = useStatsLanguage();
  const hasDifficulty = language === undefined || language === 'ja';

  const filters = readAnimeFilters(searchParams);
  const change = (next: AnimeFilters) => setSearchParams(animeAddress(next), KEEP_SCROLL);
  const search = useSearchText(filters.q, (q) => change({ ...filters, q }));

  // The address keeps the choices of Jiten while the page shows a language without them.
  const needsJiten = filters.sort !== undefined && ANIME_JITEN_SORTS.includes(filters.sort);
  const shown: AnimeFilters = hasDifficulty
    ? filters
    : { ...filters, levels: [], sort: needsJiten ? undefined : filters.sort };
  const request = animeRequest(shown, language);

  return (
    <SearchLayout<AnimeSort>
      text={search.text}
      onText={search.setText}
      placeholder="Title, genre, tag, or studio"
      hints={
        <ValueHints
          text={filters.q}
          sources={HINTS.map(({ kind, label }) => ({
            label,
            // AniList allows few requests in a minute, so typing offers only the known studios.
            queryKey: ['anime-known', kind, filters.isAdult],
            load: (text) => getAnilistOptionsFn('anime', kind === 'tags' ? 'tags' : 'makers', text, { isAdult: filters.isAdult, isKnown: true }),
            chosen: filters.values[kind],
            onChoose: (value) => {
              search.clear();
              change({ ...withAnimeValue(filters, kind, value, true), q: '' });
            },
          }))}
        />
      }
      panel={<AnimeFilterPanel filters={shown} hasDifficulty={hasDifficulty} onChange={change} />}
      chips={
        <FilterChips
          chips={animeChips(shown)}
          onChange={change}
          onClear={() => change({ ...withoutAnimeFilters(), q: filters.q, sort: filters.sort })}
        />
      }
      sort={shown.sort ?? (shown.q ? 'relevance' : 'popular')}
      sorts={keysOf(ANIME_SORT_LABELS).filter(
        (sort) => (sort !== 'relevance' || shown.q) && (hasDifficulty || !ANIME_JITEN_SORTS.includes(sort))
      )}
      sortLabels={ANIME_SORT_LABELS}
      onSort={(sort) => change({ ...filters, sort })}
    >
      {hasAnimeFilters(shown) ? (
        <section aria-label="Results">
          <BrowseResults
            queryKey={['browse', 'anime', request]}
            load={(page) => browseAnilistFn('anime', request, page)}
            width="beside"
            showsCount
          />
        </section>
      ) : (
        <div className="space-y-10">
          <BrowseSections
            types={['anime']}
            width="beside"
            onViewAll={(sort, level) => change({ ...filters, sort, levels: level ? [level] : [] })}
          />
        </div>
      )}
    </SearchLayout>
  );
}

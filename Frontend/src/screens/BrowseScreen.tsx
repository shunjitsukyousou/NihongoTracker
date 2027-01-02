import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { ImageOff, RotateCcw, Search, Star, TrendingUp, Users, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  BROWSE_MEDIA_TYPES,
  browseMediaFn,
  getBrowseGenresFn,
  TAG_SEPARATOR,
  type BrowseMediaType,
  type BrowseParams,
  type BrowseSort,
  type BrowseVoiced,
  type IBrowseItem,
} from '../api/browseApi';
import Button from '../components/ui/Button';
import DropdownSelect from '../components/ui/DropdownSelect';
import InfiniteScrollSentinel from '../components/ui/InfiniteScrollSentinel';
import MultiSelectDropdown from '../components/ui/MultiSelectDropdown';
import PageContainer from '../components/ui/PageContainer';
import QueryError from '../components/ui/QueryError';
import { useUserDataStore } from '../store/userData';
import { useStatsLanguage } from '../store/statsLanguage';
import StatsLanguageSwitcher from '../components/StatsLanguageSwitcher';
import StatusBadge from '../components/title/StatusBadge';
import TitleLink from '../components/title/TitleLink';
import { hasAdultCover } from '../utils/adultCover';
import { plural } from '../utils/plural';
import { MEDIA_TYPE_LABELS } from '../constants/labels';
import { getMediaDisplayTitle, titleLang } from '../utils/mediaTitle';

const BROWSE_SECTIONS_LABELS = {
  trending: 'Trending now',
  popular: 'Popular this year',
  rated: 'Top rated',
  beginner: 'Beginner friendly',
};

const BROWSE_DIFFICULTIES_LABELS = {
  advanced: 'Advanced (Jiten 3 to 4)',
  beginner: 'Beginner (Jiten 0 to 2)',
  intermediate: 'Intermediate (Jiten 2 to 3)',
  expert: 'Expert (Jiten 4 to 5)',
};

const BROWSE_SORTS_LABELS = {
  trending: 'Trending',
  popular: 'Popular',
  rated: 'Top rated',
  relevance: 'Relevance',
  easiest: 'Easiest',
  hardest: 'Hardest',
};

const BROWSE_VOICED_LABELS: Record<BrowseVoiced, string> = {
  any: 'Any',
  full: 'Fully voiced',
  partial: 'Partially voiced',
  ero: 'Only ero scenes voiced',
  none: 'Not voiced',
};
const DEFAULT_VOICED: BrowseVoiced = 'full';

const PAGE_SIZE = 24;
const SECTION_SIZE = 6;
const SEARCH_DEBOUNCE_MS = 350;
const FIRST_YEAR = 1970;

const DIFFICULTIES = {
  beginner: { maxJiten: 2 },
  intermediate: { minJiten: 2, maxJiten: 3 },
  advanced: { minJiten: 3, maxJiten: 4 },
  expert: { minJiten: 4 },
} as const;
type Difficulty = keyof typeof DIFFICULTIES;

const SORTS: BrowseSort[] = [
  'relevance',
  'trending',
  'popular',
  'rated',
  'easiest',
  'hardest',
];

interface Section {
  id: 'trending' | 'popular' | 'rated' | 'beginner';
  sort: BrowseSort;
  difficulty?: Difficulty;
}

const SECTIONS: Section[] = [
  { id: 'trending', sort: 'trending' },
  { id: 'popular', sort: 'popular' },
  { id: 'rated', sort: 'rated' },
  { id: 'beginner', sort: 'popular', difficulty: 'beginner' },
];

const GRID_CLASS =
  'grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6';

function parseList<T extends string>(value: string | null, allowed?: readonly T[]): T[] {
  if (!value) return [];
  const parts = value.split(',').filter(Boolean) as T[];
  return allowed ? parts.filter((part) => allowed.includes(part)) : parts;
}

function isDifficulty(value: string | null): value is Difficulty {
  return value !== null && value in DIFFICULTIES;
}

function isVoiced(value: string | null): value is BrowseVoiced {
  return value !== null && value in BROWSE_VOICED_LABELS;
}

function BrowseCard({ item }: { item: IBrowseItem }) {
  const blurAdult = useUserDataStore(
    (state) => state.user?.settings?.blurAdultContent ?? true
  );
  const image = item.contentImage || item.coverImage;
  const shouldBlur = blurAdult && hasAdultCover(item);
  const title = getMediaDisplayTitle(item);
  const meta = [
    MEDIA_TYPE_LABELS[item.type],
    item.year ? String(item.year) : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <TitleLink title={item} className="group block min-w-0" tooltip={title}>
      <div className="relative aspect-[2/3] overflow-hidden rounded-box bg-base-300 shadow-sm group-data-menu-open/title:ring-2 group-data-menu-open/title:ring-primary">
        {image ? (
          <img
            src={image}
            alt=""
            loading="lazy"
            className={`h-full w-full object-cover transition-transform duration-300 group-hover:scale-105 ${shouldBlur ? 'blur-md' : ''}`}
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center">
            <ImageOff className="h-8 w-8 text-base-content/40" />
          </div>
        )}
        {item.jitenDifficulty !== null && (
          <span className="badge badge-neutral badge-sm absolute left-2 top-2">
            {`Jiten ${item.jitenDifficulty.toFixed(1)}`}
          </span>
        )}
        <StatusBadge title={item} />
      </div>
      <p className="mt-2 line-clamp-2 text-sm font-semibold leading-snug group-hover:text-primary" lang={titleLang(item)}>
        {title}
      </p>
      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-base-content/70">
        <span>{meta}</span>
        {item.rating !== null && (
          <span className="inline-flex items-center gap-0.5">
            <Star className="h-3 w-3 fill-warning text-warning" />
            {item.rating.toFixed(1)}
          </span>
        )}
        {item.readers > 0 && (
          <span
            className="inline-flex items-center gap-0.5"
            title={`${item.readers} ${plural(item.readers, 'user', 'users')} logged this in the last year`}
          >
            <Users className="h-3 w-3" />
            {item.readers}
          </span>
        )}
      </div>
    </TitleLink>
  );
}

function SkeletonGrid({ count }: { count: number }) {
  return (
    <div className={GRID_CLASS} aria-busy="true">
      {Array.from({ length: count }, (_, index) => (
        <div key={index}>
          <div className="skeleton aspect-[2/3] w-full" />
          <div className="skeleton mt-2 h-4 w-3/4" />
        </div>
      ))}
    </div>
  );
}

function BrowseSection({
  section,
  types,
  voiced,
  onViewAll,
}: {
  section: Section;
  types: BrowseMediaType[];
  voiced?: BrowseVoiced;
  onViewAll: () => void;
}) {
  const language = useStatsLanguage();
  const params: BrowseParams = {
    types,
    language,
    voiced,
    sort: section.sort,
    limit: SECTION_SIZE,
    ...(section.difficulty ? DIFFICULTIES[section.difficulty] : {}),
  };
  const query = useQuery({
    queryKey: ['browse', 'section', section.id, types, language, voiced],
    queryFn: () => browseMediaFn(params),
    staleTime: 10 * 60 * 1000,
  });

  if (query.isSuccess && query.data.items.length === 0) return null;

  return (
    <section className="space-y-4">
      <div className="flex items-end justify-between gap-3">
        <h2 className="text-base font-bold uppercase tracking-wide">
          {BROWSE_SECTIONS_LABELS[section.id]}
        </h2>
        <button
          type="button"
          className="btn btn-ghost btn-xs"
          onClick={onViewAll}
        >
          View all
        </button>
      </div>
      {query.isPending && <SkeletonGrid count={SECTION_SIZE} />}
      {query.isError && (
        <QueryError error={query.error} onRetry={() => void query.refetch()} />
      )}
      {query.isSuccess && (
        <div className={GRID_CLASS}>
          {query.data.items.map((item) => (
            <BrowseCard key={item.contentId} item={item} />
          ))}
        </div>
      )}
    </section>
  );
}

function BrowseResults({ params }: { params: BrowseParams }) {
  const query = useInfiniteQuery({
    queryKey: ['browse', 'results', params],
    queryFn: ({ pageParam }) =>
      browseMediaFn({ ...params, page: pageParam, limit: PAGE_SIZE }),
    initialPageParam: 1,
    getNextPageParam: (lastPage) =>
      lastPage.hasMore ? lastPage.page + 1 : undefined,
    staleTime: 5 * 60 * 1000,
  });

  if (query.isPending) return <SkeletonGrid count={12} />;
  if (query.isError) {
    return <QueryError error={query.error} onRetry={() => void query.refetch()} />;
  }
  const items = query.data.pages.flatMap((page) => page.items);
  if (!items.length) {
    return (
      <p className="surface-muted p-6 text-center text-sm text-base-content/70">
        No titles match these filters.
      </p>
    );
  }
  return (
    <div className="space-y-6">
      <div className={GRID_CLASS}>
        {items.map((item) => (
          <BrowseCard key={item.contentId} item={item} />
        ))}
      </div>
      <InfiniteScrollSentinel
        hasNextPage={Boolean(query.hasNextPage)}
        isFetchingNextPage={query.isFetchingNextPage}
        onLoadMore={() => void query.fetchNextPage()}
      />
    </div>
  );
}

export default function BrowseScreen() {
  const [searchParams, setSearchParams] = useSearchParams();

  const q = searchParams.get('q') ?? '';
  const types = parseList<BrowseMediaType>(searchParams.get('types'), BROWSE_MEDIA_TYPES);
  const genres = parseList<string>(searchParams.get('genres'));
  const tags = searchParams.get('tags')?.split(TAG_SEPARATOR).filter(Boolean) ?? [];
  const yearParam = Number(searchParams.get('year'));
  const year = Number.isInteger(yearParam) && yearParam > 0 ? yearParam : undefined;
  const difficultyParam = searchParams.get('difficulty');
  const difficulty = isDifficulty(difficultyParam) ? difficultyParam : undefined;
  const sortParam = searchParams.get('sort') as BrowseSort | null;
  const sort =
    sortParam && SORTS.includes(sortParam) && (sortParam !== 'relevance' || q)
      ? sortParam
      : undefined;

  const hasVns = types.length === 0 || types.includes('vn');
  const voicedParam = searchParams.get('voiced');
  const chosenVoiced = isVoiced(voicedParam) ? voicedParam : DEFAULT_VOICED;
  const voiced = hasVns ? chosenVoiced : undefined;

  const adult = searchParams.get('adult') === 'true';

  const [searchText, setSearchText] = useState(q);
  const lastWrittenQuery = useRef(q);

  const updateParams = (changes: Record<string, string | undefined>) => {
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current);
        for (const [key, value] of Object.entries(changes)) {
          if (value) next.set(key, value);
          else next.delete(key);
        }
        return next;
      },
      { replace: true }
    );
  };

  // Back and Forward can change the query without typing.
  useEffect(() => {
    if (q !== lastWrittenQuery.current) {
      lastWrittenQuery.current = q;
      setSearchText(q);
    }
  }, [q]);

  useEffect(() => {
    const trimmed = searchText.trim();
    if (trimmed === lastWrittenQuery.current) return undefined;
    const timer = window.setTimeout(() => {
      lastWrittenQuery.current = trimmed;
      updateParams({ q: trimmed || undefined });
    }, SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
    // updateParams only wraps setSearchParams, which is stable.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchText]);

  const language = useStatsLanguage();
  const genresQuery = useQuery({
    queryKey: ['browse', 'genres', types, language, adult],
    queryFn: () => getBrowseGenresFn(types, language, adult),
    staleTime: 60 * 60 * 1000,
  });

  const isFiltering = Boolean(q || genres.length || tags.length || year || difficulty || sort || adult);
  const hasAnyFilter = isFiltering || types.length > 0 || chosenVoiced !== DEFAULT_VOICED;
  const activeSort: BrowseSort = sort ?? (q ? 'relevance' : 'popular');

  const params: BrowseParams = {
    q: q || undefined,
    types,
    language,
    genres,
    tags,
    year,
    sort,
    voiced,
    adult,
    ...(difficulty ? DIFFICULTIES[difficulty] : {}),
  };

  const currentYear = new Date().getFullYear();
  const years = Array.from(
    { length: currentYear + 1 - FIRST_YEAR + 1 },
    (_, index) => currentYear + 1 - index
  );

  const typeOptions = BROWSE_MEDIA_TYPES.map((type) => ({
    value: type,
    label: MEDIA_TYPE_LABELS[type],
  }));
  const genreOptions = [...new Set([...(genresQuery.data ?? []), ...genres])].map(
    (genre) => ({ value: genre, label: genre })
  );

  const resetAll = () => {
    lastWrittenQuery.current = '';
    setSearchText('');
    setSearchParams(new URLSearchParams(), { replace: true });
  };

  const labelClass = 'mb-2 block text-sm font-semibold';

  return (
    <PageContainer className="space-y-10">
      <h1 className="sr-only">Browse</h1>
      <StatsLanguageSwitcher />
      <div className="grid grid-cols-2 items-end gap-4 md:grid-cols-3 lg:grid-cols-4">
        <div className="col-span-2 md:col-span-3 lg:col-span-2">
          <label htmlFor="browse-search" className={labelClass}>
            Search
          </label>
          <label className="input w-full focus-within:input-primary">
            <Search className="h-4 w-4 opacity-60" />
            <input
              id="browse-search"
              type="search"
              className="grow"
              value={searchText}
              maxLength={100}
              onChange={(event) => setSearchText(event.target.value)}
            />
          </label>
        </div>
        <div className="*:w-full">
          <span className={labelClass}>Type</span>
          <MultiSelectDropdown
            label={
              types.length === 0
                ? 'Any'
                : types.length === 1
                  ? MEDIA_TYPE_LABELS[types[0]]
                  : `${types.length} ${plural(types.length, 'type', 'types')}`
            }
            options={typeOptions}
            value={types}
            onChange={(next) =>
              updateParams({
                types: next.length ? next.join(',') : undefined,
                genres: undefined,
                tags: undefined,
              })
            }
            selectAllLabel="Select all"
            selectNoneLabel="Clear"
          />
        </div>
        <div className="*:w-full">
          <span className={labelClass}>Genres</span>
          {genreOptions.length === 0 ? (
            <DropdownSelect
              className="w-full"
              aria-label="Genres"
              value=""
              disabled
            >
              <option value="">Any</option>
            </DropdownSelect>
          ) : (
          <MultiSelectDropdown
            label={
              genres.length === 0
                ? 'Any'
                : genres.length === 1
                  ? genres[0]
                  : `${genres.length} ${plural(genres.length, 'genre', 'genres')}`
            }
            options={genreOptions}
            value={genres}
            onChange={(next) =>
              updateParams({
                genres: next.length ? next.slice(0, 5).join(',') : undefined,
              })
            }
            selectAllLabel="Select all"
            selectNoneLabel="Clear"
          />
          )}
        </div>
        <div>
          <span className={labelClass}>Year</span>
          <DropdownSelect
            className="w-full"
            aria-label="Year"
            value={year ? String(year) : ''}
            onChange={(event) => updateParams({ year: event.target.value || undefined })}
          >
            <option value="">Any</option>
            {years.map((value) => (
              <option key={value} value={String(value)}>
                {value}
              </option>
            ))}
          </DropdownSelect>
        </div>
        <div>
          <span className={labelClass}>Difficulty</span>
          <DropdownSelect
            className="w-full"
            aria-label="Difficulty"
            value={difficulty ?? ''}
            onChange={(event) =>
              updateParams({ difficulty: event.target.value || undefined })
            }
          >
            <option value="">Any</option>
            {(Object.keys(DIFFICULTIES) as Difficulty[]).map((value) => (
              <option key={value} value={value}>
                {BROWSE_DIFFICULTIES_LABELS[value]}
              </option>
            ))}
          </DropdownSelect>
        </div>
        {hasVns && (
          <div>
            <span className={labelClass}>VN voicing</span>
            <DropdownSelect
              className="w-full"
              aria-label="VN voicing"
              value={chosenVoiced}
              onChange={(event) =>
                updateParams({
                  voiced:
                    event.target.value === DEFAULT_VOICED
                      ? undefined
                      : event.target.value,
                })
              }
            >
              {(Object.keys(BROWSE_VOICED_LABELS) as BrowseVoiced[]).map((value) => (
                <option key={value} value={value}>
                  {BROWSE_VOICED_LABELS[value]}
                </option>
              ))}
            </DropdownSelect>
          </div>
        )}
        <div>
          <span className={labelClass}>Sort</span>
          <DropdownSelect
            className="w-full"
            aria-label="Sort"
            value={activeSort}
            onChange={(event) => updateParams({ sort: event.target.value })}
          >
            {SORTS.filter((value) => value !== 'relevance' || q).map((value) => (
              <option key={value} value={value}>
                {BROWSE_SORTS_LABELS[value]}
              </option>
            ))}
          </DropdownSelect>
        </div>
        <label className="flex h-10 cursor-pointer items-center gap-3 text-sm font-semibold">
          <input
            type="checkbox"
            className="toggle toggle-primary"
            checked={adult}
            onChange={(event) =>
              updateParams({
                adult: event.target.checked ? 'true' : undefined,
                genres: undefined,
                tags: undefined,
              })
            }
          />
          Adult titles only
        </label>
      </div>

      {hasAnyFilter && (
        <div className="-mt-6 flex flex-wrap items-center gap-2">
          {tags.length > 0 && (
            <ul className="flex flex-wrap gap-2" aria-label="Tags">
              {tags.map((tag) => (
                <li key={tag}>
                  <Button
                    size="xs"
                    appearance="outline"
                    aria-label={`Remove the tag ${tag}`}
                    onClick={() => updateParams({ tags: tags.filter((other) => other !== tag).join(TAG_SEPARATOR) || undefined })}
                  >
                    {tag}
                    <X className="size-3.5" aria-hidden="true" />
                  </Button>
                </li>
              ))}
            </ul>
          )}
          <Button size="sm" appearance="ghost" className="ml-auto" onClick={resetAll}>
            <RotateCcw className="h-4 w-4" />
            Reset filters
          </Button>
        </div>
      )}

      {isFiltering ? (
        <section className="space-y-4">
          <h2 className="flex items-center gap-2 text-base font-bold uppercase tracking-wide">
            {activeSort === 'trending' && <TrendingUp className="h-4 w-4 text-primary" />}
            {q ? `Results for "${q}"` : BROWSE_SORTS_LABELS[activeSort]}
          </h2>
          <BrowseResults params={params} />
        </section>
      ) : (
        SECTIONS.map((section) => (
          <BrowseSection
            key={section.id}
            section={section}
            types={types}
            voiced={voiced}
            onViewAll={() =>
              updateParams({ sort: section.sort, difficulty: section.difficulty })
            }
          />
        ))
      )}
    </PageContainer>
  );
}

import { useQuery } from '@tanstack/react-query';
import { RotateCcw, Search, TrendingUp, X } from 'lucide-react';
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
} from '../../api/browseApi';
import { DIFFICULTIES, type Difficulty } from '../../constants/browse';
import { useSearchText } from '../../hooks/useSearchText';
import { useStatsLanguage } from '../../store/statsLanguage';
import { plural } from '../../utils/plural';
import Button from '../ui/Button';
import DropdownSelect from '../ui/DropdownSelect';
import MultiSelectDropdown from '../ui/MultiSelectDropdown';
import { BrowseResults } from './BrowseGrid';
import BrowseSections from './BrowseSections';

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
const FIRST_YEAR = 1970;

const SORTS: BrowseSort[] = [
  'relevance',
  'trending',
  'popular',
  'rated',
  'easiest',
  'hardest',
];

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

/** Browse for all types together, or for one type without a page of its own. */
export default function TypeBrowse() {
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

  const search = useSearchText(q, (text) => updateParams({ q: text || undefined }));

  const language = useStatsLanguage();
  const genresQuery = useQuery({
    queryKey: ['browse', 'genres', types, language, adult],
    queryFn: () => getBrowseGenresFn(types, language, adult),
    staleTime: 60 * 60 * 1000,
  });

  const isFiltering = Boolean(q || genres.length || tags.length || year || difficulty || sort || adult);
  const hasAnyFilter = isFiltering || chosenVoiced !== DEFAULT_VOICED;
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

  const genreOptions = [...new Set([...(genresQuery.data ?? []), ...genres])].map(
    (genre) => ({ value: genre, label: genre })
  );

  const resetAll = () => {
    search.clear();
    setSearchParams(types.length ? { types: types.join(',') } : {}, { replace: true });
  };

  const labelClass = 'mb-2 block text-sm font-semibold';

  return (
    <>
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
              value={search.text}
              maxLength={100}
              onChange={(event) => search.setText(event.target.value)}
            />
          </label>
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
          <BrowseResults
            queryKey={['browse', 'results', params]}
            load={(page) => browseMediaFn({ ...params, page, limit: PAGE_SIZE })}
          />
        </section>
      ) : (
        <BrowseSections
          types={types}
          voiced={voiced}
          onViewAll={(nextSort, nextDifficulty) => updateParams({ sort: nextSort, difficulty: nextDifficulty })}
        />
      )}
    </>
  );
}

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { BookOpen, Star } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getTasteRecommendationsFn } from '../api/mediaSocialApi';
import { useNativePageState } from '../native/useNativePageState';
import { useUserDataStore } from '../store/userData';
import {
  ITasteRecommendationItem,
  TasteRecommendationFilters,
  TasteRecommendationSort,
  TasteRecommendationType,
} from '../types';
import DropdownSelect from './ui/DropdownSelect';
import MultiSelectDropdown from './ui/MultiSelectDropdown';
import { BTN } from './ui/buttons';
import QueryError from './ui/QueryError';
import Spinner from './ui/Spinner';
import { useStatsLanguage } from '../store/statsLanguage';
import { plural } from '../utils/plural';
import { MEDIA_TYPE_LABELS } from '../constants/labels';

const REASON_LABELS = {
  tag: 'Tag',
  writer: 'Writer',
  director: 'Director',
  seiyuu: 'Voice',
  developer: 'Studio',
};

const SORT_LABELS = {
  match: 'Best match',
  rating: 'Highest score',
  popularity: 'Most popular',
};

function itemTitle(item: ITasteRecommendationItem): string {
  return item.title.contentTitleEnglish || item.title.contentTitleRomaji || item.title.contentTitleNative;
}

const TYPES: TasteRecommendationType[] = ['vn', 'anime', 'manga', 'light-novel'];
const SORTS: TasteRecommendationSort[] = ['match', 'rating', 'popularity'];
const MIN_SCORES = [0, 6, 7, 7.5, 8, 8.5, 9];
const MAX_GENRES = 5;
const EMPTY_FILTERS: TasteRecommendationFilters = {
  genres: [],
  minScore: 0,
  sort: 'match',
  hideListed: false,
};

/** "For you": titles that match the taste of the titles the user logged. */
function TasteRecommendations({ limit }: { limit: number }) {
  const { user } = useUserDataStore();
  const blurAdult = user?.settings?.blurAdultContent ?? true;
  const [type, setType] = useNativePageState<TasteRecommendationType>('recommendations:tasteType', () => 'vn');
  const [filters, setFilters] = useNativePageState<TasteRecommendationFilters>(
    'recommendations:tasteFilters',
    () => EMPTY_FILTERS,
  );
  const language = useStatsLanguage();
  const query = useQuery({
    queryKey: ['tasteRecommendations', type, filters, limit, language],
    queryFn: () => getTasteRecommendationsFn(type, filters, limit, language),
    staleTime: 10 * 60 * 1000,
    placeholderData: keepPreviousData,
  });
  const isVn = type === 'vn';
  const hasFilters = filters.genres.length > 0 || filters.minScore > 0 || filters.hideListed;
  // Keep the genre list while new results load, but not the genres of another type.
  const genreSource = query.isPlaceholderData ? [] : (query.data?.availableGenres ?? []);
  const genreOptions = [...new Set([...filters.genres, ...genreSource])].map((genre) => ({
    value: genre,
    label: genre,
  }));

  const changeType = (value: TasteRecommendationType) => {
    setType(value);
    // Genres differ between VNDB and AniList, so they reset with the type.
    setFilters((current) => ({ ...current, genres: [] }));
  };

  let content;
  if (query.isLoading) {
    content = (
      <div className="flex justify-center py-16" aria-busy="true">
        <Spinner size="lg" />
      </div>
    );
  } else if (query.isError) {
    content = <QueryError error={query.error} onRetry={() => void query.refetch()} retrying={query.isFetching} />;
  } else if (!query.data || query.data.items.length === 0) {
    content = (
      <div className="surface-muted rounded-box flex flex-col items-center gap-2 px-4 py-10 text-center">
        <BookOpen className="h-8 w-8 text-base-content/40" />
        <p className="font-medium">
          {query.data?.basedOn && hasFilters
            ? 'No titles match these filters.'
            : query.data?.basedOn
              ? 'No new matches for now.'
              : isVn
                ? 'Log a visual novel linked to VNDB to get recommendations for your taste.'
                : 'Log an anime, manga, or light novel linked to AniList to get recommendations for your taste.'}
        </p>
      </div>
    );
  } else {
    content = <TasteGrid data={query.data.items} blurAdult={blurAdult} basedOn={query.data.basedOn} isVn={isVn} />;
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="join">
          {TYPES.map((value) => (
            <button
              key={value}
              type="button"
              className={type === value ? BTN.segmentActive : BTN.segment}
              aria-pressed={type === value}
              onClick={() => changeType(value)}
            >
              {MEDIA_TYPE_LABELS[value]}
            </button>
          ))}
        </div>
        <MultiSelectDropdown
          size="sm"
          label={
            filters.genres.length === 0
              ? 'All genres'
              : `${filters.genres.length} ${plural(filters.genres.length, 'genre', 'genres')}`
          }
          options={genreOptions}
          value={filters.genres}
          onChange={(genres) => setFilters({ ...filters, genres: genres.slice(0, MAX_GENRES) })}
          selectAllLabel="Select all"
          selectNoneLabel="Clear"
        />
        <DropdownSelect
          className="btn-sm w-32"
          aria-label="Minimum score"
          value={filters.minScore}
          onChange={(event) => setFilters({ ...filters, minScore: Number(event.target.value) })}
        >
          {MIN_SCORES.map((score) => (
            <option key={score} value={score}>
              {score === 0
                ? 'Any score'
                : `${score.toFixed(1)} or more`}
            </option>
          ))}
        </DropdownSelect>
        <DropdownSelect
          className="btn-sm w-40"
          aria-label="Sort by"
          value={filters.sort}
          onChange={(event) =>
            setFilters({
              ...filters,
              sort: event.target.value as TasteRecommendationSort,
            })
          }
        >
          {SORTS.map((sort) => (
            <option key={sort} value={sort}>
              {SORT_LABELS[sort]}
            </option>
          ))}
        </DropdownSelect>
        <label className="flex h-8 cursor-pointer items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="checkbox checkbox-primary checkbox-sm"
            checked={filters.hideListed}
            onChange={(event) => setFilters({ ...filters, hideListed: event.target.checked })}
          />
          Hide titles in my list
        </label>
        {hasFilters && (
          <button
            type="button"
            className={BTN.action}
            onClick={() => setFilters({ ...EMPTY_FILTERS, sort: filters.sort })}
          >
            Clear filters
          </button>
        )}
      </div>
      {content}
    </div>
  );
}

function TasteGrid({
  data,
  basedOn,
  blurAdult,
  isVn,
}: {
  data: ITasteRecommendationItem[];
  basedOn: number;
  blurAdult: boolean;
  isVn: boolean;
}) {
  return (
    <div className="space-y-4">
      <p className="text-sm text-base-content/70">
        {isVn
          ? `Based on ${basedOn} visual ${plural(basedOn, 'novel', 'novels')} you logged.`
          : `Based on ${basedOn} anime, manga, ${plural(basedOn, 'or light novel', 'and light novels')} you logged.`}
      </p>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-6">
        {data.map((item) => {
          const image = item.contentImage || item.coverImage;
          const shouldBlur =
            blurAdult && (item.type === 'vn' ? item.isAdultImage : item.isAdult);
          return (
            <Link
              key={item.contentId}
              to={`/${item.type}/${encodeURIComponent(item.contentId)}`}
              className="group block min-w-0"
            >
              <div className="relative aspect-[2/3] overflow-hidden rounded-field bg-base-300">
                {image ? (
                  <img
                    src={image}
                    alt=""
                    loading="lazy"
                    className={`h-full w-full object-cover transition-transform group-hover:scale-105 ${shouldBlur ? 'blur-sm' : ''}`}
                  />
                ) : null}
                <span className="badge badge-primary badge-sm absolute left-1 top-1">
                  {`${item.match}% match`}
                </span>
              </div>
              <p className="mt-1 line-clamp-2 text-sm font-medium group-hover:underline">{itemTitle(item)}</p>
              {item.rating ? (
                <p className="inline-flex items-center gap-1 text-xs text-base-content/70">
                  <Star className="h-3 w-3" />
                  {(item.rating / 10).toFixed(1)}
                </p>
              ) : null}
              <ul className="mt-1 space-y-0.5 text-xs text-base-content/70">
                {item.reasons.map((reason) => (
                  <li key={`${reason.kind}:${reason.name}`} className="truncate" title={reason.name}>
                    {`${REASON_LABELS[reason.kind]}: ${reason.name}`}
                  </li>
                ))}
              </ul>
            </Link>
          );
        })}
      </div>
    </div>
  );
}

export default TasteRecommendations;

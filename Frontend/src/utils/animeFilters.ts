import type { AnimeValueKind, IBrowseItem } from '../api/browseApi';
import { LEVEL_LABELS, type Difficulty } from '../constants/browse';
import {
  filledFields,
  genresIn,
  joinValues,
  keysOf,
  listOf,
  readYear,
  valuesIn,
  withChosen,
  writeValue,
  type ChosenValue,
  type ChosenValues,
} from './browseFilters';
import { plural } from './plural';

export type AnimeSort = 'relevance' | 'popular' | 'rated' | 'newest' | 'trending' | 'easiest' | 'hardest';
export type AnimeFormat = 'tv' | 'ova' | 'ona' | 'special';
export type AnimeEpisodes = 'short' | 'middle' | 'long';
export type AnimeSeason = 'winter' | 'spring' | 'summer' | 'fall';
export type AnimeSource = 'manga' | 'light-novel' | 'novel' | 'vn' | 'game' | 'original';

export interface AnimeFilters {
  q: string;
  /** Genres are tags too. */
  values: Record<AnimeValueKind, ChosenValues>;
  formats: AnimeFormat[];
  episodes: AnimeEpisodes[];
  /** AniList looks for one season at a time. */
  season?: AnimeSeason;
  sources: AnimeSource[];
  levels: Difficulty[];
  from?: number;
  to?: number;
  isAdult: boolean;
  sort?: AnimeSort;
}

export const ANIME_KINDS: AnimeValueKind[] = ['tags', 'studios'];
export const FORMAT_LABELS: Record<AnimeFormat, string> = { tv: 'TV', ova: 'OVA', ona: 'ONA', special: 'Special' };
export const EPISODE_LABELS: Record<AnimeEpisodes, string> = { short: 'Up to 13', middle: '14 to 26', long: 'Over 26' };
export const SEASON_LABELS: Record<AnimeSeason, string> = { winter: 'Winter', spring: 'Spring', summer: 'Summer', fall: 'Fall' };
export const SOURCE_LABELS: Record<AnimeSource, string> = {
  manga: 'Manga',
  'light-novel': 'Light novel',
  novel: 'Novel',
  vn: 'Visual novel',
  game: 'Video game',
  original: 'Original',
};
export const ANIME_SORT_LABELS: Record<AnimeSort, string> = {
  relevance: 'Relevance',
  popular: 'Popular',
  rated: 'Top rated',
  newest: 'Newest',
  trending: 'Trending',
  easiest: 'Easiest',
  hardest: 'Hardest',
};
/** Jiten gives these, and it has only Japanese titles. */
export const ANIME_JITEN_SORTS: AnimeSort[] = ['easiest', 'hardest'];

/** Reads the address. Links to one genre, tag, or year of other pages work too. */
export function readAnimeFilters(params: URLSearchParams): AnimeFilters {
  const q = params.get('q') ?? '';
  const sort = keysOf(ANIME_SORT_LABELS).find((known) => known === params.get('sort'));
  const year = readYear(params.get('year'));
  return {
    q,
    values: { tags: [...genresIn(params), ...valuesIn(params, 'tags')], studios: valuesIn(params, 'studios') },
    formats: listOf(params.get('format'), keysOf(FORMAT_LABELS)),
    episodes: listOf(params.get('episodes'), keysOf(EPISODE_LABELS)),
    season: keysOf(SEASON_LABELS).find((known) => known === params.get('season')),
    sources: listOf(params.get('source'), keysOf(SOURCE_LABELS)),
    levels: listOf(params.get('levels'), keysOf(LEVEL_LABELS)),
    from: readYear(params.get('from')) ?? year,
    to: readYear(params.get('to')) ?? year,
    isAdult: params.get('age') === 'adult' || params.get('adult') === 'true',
    sort: sort === 'relevance' && !q ? undefined : sort,
  };
}

function fieldsOf(filters: AnimeFilters, write: (value: ChosenValue) => string): Record<string, string> {
  return filledFields([
    ['q', filters.q],
    ...ANIME_KINDS.flatMap((kind): [string, string][] => [
      [kind, joinValues(filters.values[kind], true, write)],
      [`not-${kind}`, joinValues(filters.values[kind], false, write)],
    ]),
    ['format', filters.formats.join(',')],
    ['episodes', filters.episodes.join(',')],
    ['season', filters.season],
    ['source', filters.sources.join(',')],
    ['levels', filters.levels.join(',')],
    ['from', filters.from],
    ['to', filters.to],
    ['age', filters.isAdult ? 'adult' : undefined],
    ['sort', filters.sort],
  ]);
}

export const animeAddress = (filters: AnimeFilters) =>
  new URLSearchParams({ types: 'anime', ...fieldsOf(filters, writeValue) });

/** The parameters for the server. A studio has an ID, and a tag has only its name. */
export function animeRequest(filters: AnimeFilters, language?: string): Record<string, string> {
  const fields = fieldsOf(filters, (value) => value.id ?? value.name);
  return language ? { ...fields, language } : fields;
}

/** Without a filter, the page shows the rows of popular titles. */
export const hasAnimeFilters = (filters: AnimeFilters) => Object.keys(fieldsOf(filters, writeValue)).length > 0;

export const withoutAnimeFilters = () => readAnimeFilters(new URLSearchParams());

export function withAnimeValue(
  filters: AnimeFilters,
  kind: AnimeValueKind,
  value: ChosenValue,
  isWanted?: boolean,
): AnimeFilters {
  return { ...filters, values: { ...filters.values, [kind]: withChosen(filters.values[kind], value, isWanted) } };
}

/** The number of episodes of an anime on its card. */
export const episodesText = ({ episodes }: { episodes?: IBrowseItem['episodes'] }) =>
  episodes ? `${episodes} ${plural(episodes, 'episode', 'episodes')}` : null;

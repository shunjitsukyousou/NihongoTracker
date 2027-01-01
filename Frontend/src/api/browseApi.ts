import api from './axiosConfig';
import { IMediaDocument } from '../types';

export type BrowseMediaType = Exclude<IMediaDocument['type'], 'video'>;

export const BROWSE_MEDIA_TYPES: BrowseMediaType[] = [
  'anime',
  'manga',
  'light-novel',
  'vn',
  'game',
  'movie',
  'tv show',
  'book',
];

export type BrowseSort =
  | 'relevance'
  | 'trending'
  | 'popular'
  | 'rated'
  | 'easiest'
  | 'hardest';

/** The best voicing of the releases of a VN. */
export type BrowseVoiced = 'any' | 'full' | 'partial' | 'ero' | 'none';

/** A name of a tag can have a comma. */
export const TAG_SEPARATOR = '|';

export interface BrowseParams {
  q?: string;
  types?: BrowseMediaType[];
  genres?: string[];
  /** Each tag must match. */
  tags?: string[];
  year?: number;
  minJiten?: number;
  maxJiten?: number;
  sort?: BrowseSort;
  /** Filters only VNs. */
  voiced?: BrowseVoiced;
  /** Shows only adult titles. */
  adult?: boolean;
  page?: number;
  limit?: number;
  /** One language, or undefined for all languages of the user. */
  language?: string;
}

export interface IBrowseItem {
  contentId: string;
  type: BrowseMediaType;
  title: IMediaDocument['title'];
  originalLanguage?: string | null;
  contentImage: string | null;
  coverImage: string | null;
  isAdult: boolean;
  isAdultImage: boolean;
  jitenDifficulty: number | null;
  genres: string[];
  year: number | null;
  readers: number;
  rating: number | null;
  /** The length of a VN from a search of VNDB, from 1 (very short) to 5 (very long). */
  length?: number | null;
  /** The average play time of a VN from a search of VNDB. */
  minutes?: number | null;
  /** The number of episodes of an anime from a search of AniList. */
  episodes?: number | null;
  /** The number of volumes of a finished manga or light novel from a search of AniList. */
  volumes?: number | null;
  isOngoing?: boolean;
}

export interface IBrowseResponse {
  items: IBrowseItem[];
  page: number;
  hasMore: boolean;
}

export async function browseMediaFn(
  params: BrowseParams
): Promise<IBrowseResponse> {
  const { data } = await api.get<IBrowseResponse>('/media/browse', {
    params: {
      q: params.q || undefined,
      types: params.types?.length ? params.types.join(',') : undefined,
      genres: params.genres?.length ? params.genres.join(',') : undefined,
      tags: params.tags?.length ? params.tags.join(TAG_SEPARATOR) : undefined,
      year: params.year,
      minJiten: params.minJiten,
      maxJiten: params.maxJiten,
      sort: params.sort,
      voiced: params.voiced,
      adult: params.adult || undefined,
      page: params.page,
      limit: params.limit,
      language: params.language,
    },
  });
  return data;
}

export async function getBrowseGenresFn(
  types: BrowseMediaType[],
  language?: string,
  adult?: boolean
): Promise<string[]> {
  const { data } = await api.get<{ genres: string[] }>('/media/browse/genres', {
    params: { types: types.length ? types.join(',') : undefined, language, adult: adult || undefined },
  });
  return data.genres;
}

/** The values of a VN that the owner searches by name. */
export type VnValueKind = 'tags' | 'developers' | 'writers' | 'traits';
/** The same for an anime. Genres are tags too. */
export type AnimeValueKind = 'tags' | 'studios';
/** The same for a manga or a light novel. */
export type MangaValueKind = 'tags' | 'authors';

/** A value that a filter offers. */
export interface IBrowseOption {
  /** A tag of AniList has only its name. */
  id: string | null;
  name: string;
  /** The group of a trait, such as Personality. */
  group: string | null;
}

async function searchTitles(path: string, params: Record<string, string>, page: number): Promise<IBrowseResponse> {
  const { data } = await api.get<IBrowseResponse>(path, { params: { ...params, page } });
  return data;
}

/** Without a text, the answer has the most common values. */
async function getOptions(path: string, params: Record<string, string | boolean | undefined>): Promise<IBrowseOption[]> {
  const { data } = await api.get<{ items: IBrowseOption[] }>(path, { params });
  return data.items;
}

/** Searches VNDB. `vnRequest` makes the parameters from the filters of the page. */
export const browseVnsFn = (params: Record<string, string>, page: number) =>
  searchTitles('/media/browse/vns', params, page);

export const getVnOptionsFn = (kind: VnValueKind, q: string, age?: string) =>
  getOptions('/media/browse/vns/options', { kind, q: q || undefined, age });

/** The types that AniList has. */
export type AnilistType = 'anime' | 'manga' | 'light-novel';

/** Searches AniList. `animeRequest` and `mangaRequest` make the parameters from the filters of the page. */
export const browseAnilistFn = (type: AnilistType, params: Record<string, string>, page: number) =>
  searchTitles(`/media/browse/anilist/${type}`, params, page);

/** The makers are studios for anime, and authors for the other types. */
export const getAnilistOptionsFn = (
  type: AnilistType,
  kind: 'tags' | 'makers',
  q: string,
  { isAdult, isKnown }: {
    isAdult: boolean;
    /** Gives only makers of popular titles, without a request to AniList. */
    isKnown?: boolean;
  },
) =>
  getOptions(`/media/browse/anilist/${type}/options`, {
    kind, q: q || undefined, age: isAdult ? 'adult' : undefined, known: isKnown || undefined,
  });

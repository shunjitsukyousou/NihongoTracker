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
  trendingReaders: number;
  rating: number | null;
}

interface IBrowseResponse {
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

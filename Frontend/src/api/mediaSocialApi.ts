import api from './axiosConfig';
import {
  IMediaDocument,
  ILevelRecommendationsResponse,
  IRelatedTitlesResponse,
  ITasteRecommendationsResponse,
  IWorks,
  TasteRecommendationFilters,
  TasteRecommendationType,
  LevelRecommendationCategory,
} from '../types';

export interface LevelRecommendationFilters {
  types: IMediaDocument['type'][];
  genres: string[];
  /** Moves the difficulty window, in Jiten. */
  shift: number;
  /** Inclusive XP challenge bonus range, in percent. */
  bonusMin: number;
  bonusMax: number;
  sort: LevelRecommendationSort;
}

export type LevelRecommendationSort =
  | 'recommended'
  | 'popular'
  | 'easiest'
  | 'hardest';

export const LEVEL_BONUS_MAX_PERCENT = 30;

export async function getLevelRecommendationsFn(params: {
  category: LevelRecommendationCategory;
  limit?: number;
  filters?: LevelRecommendationFilters;
  language?: string;
}): Promise<ILevelRecommendationsResponse> {
  const { category, limit, filters, language } = params;
  const { data } = await api.get<ILevelRecommendationsResponse>(
    '/media-recommendations/level',
    {
      params: {
        category,
        limit,
        language,
        types: filters?.types.length ? filters.types.join(',') : undefined,
        genres: filters?.genres.length ? filters.genres.join(',') : undefined,
        shift: filters?.shift ? filters.shift : undefined,
        bonusMin: filters?.bonusMin ? filters.bonusMin : undefined,
        bonusMax:
          filters && filters.bonusMax < LEVEL_BONUS_MAX_PERCENT
            ? filters.bonusMax
            : undefined,
        sort:
          filters && filters.sort !== 'recommended' ? filters.sort : undefined,
      },
    }
  );
  return data;
}

export async function dismissLevelRecommendationFn(
  mediaType: IMediaDocument['type'],
  mediaId: string
): Promise<void> {
  await api.post('/media-recommendations/level/dismissals', {
    mediaType,
    mediaId,
  });
}

export async function restoreLevelRecommendationFn(
  mediaType: IMediaDocument['type'],
  mediaId: string
): Promise<void> {
  await api.delete(
    `/media-recommendations/level/dismissals/${encodeURIComponent(mediaType)}/${encodeURIComponent(mediaId)}`
  );
}

export async function getRelatedTitlesFn(
  mediaType: IMediaDocument['type'],
  mediaId: string
): Promise<IRelatedTitlesResponse> {
  const { data } = await api.get<IRelatedTitlesResponse>(
    `/media/${encodeURIComponent(mediaType)}/${encodeURIComponent(mediaId)}/related`
  );
  return data;
}

export async function getWorksFn(makerId: string, page: number): Promise<IWorks> {
  const { data } = await api.get<IWorks>(`/makers/${encodeURIComponent(makerId)}`, { params: { page } });
  return data;
}

export async function getTasteRecommendationsFn(
  type: TasteRecommendationType,
  filters: TasteRecommendationFilters,
  limit?: number,
  language?: string
): Promise<ITasteRecommendationsResponse> {
  const { data } = await api.get<ITasteRecommendationsResponse>(
    '/media-recommendations/taste',
    {
      params: {
        type,
        limit,
        language,
        genres: filters.genres.length ? filters.genres.join(',') : undefined,
        minScore: filters.minScore > 0 ? filters.minScore : undefined,
        sort: filters.sort === 'match' ? undefined : filters.sort,
        hideListed: filters.hideListed ? 'true' : undefined,
      },
    }
  );
  return data;
}

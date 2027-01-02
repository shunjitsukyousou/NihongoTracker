import api from './axiosConfig';
import type { IFavoriteMaker, IMakerPreview, IMakerRef } from '../types';

const FAVORITES = '/users/favorite-makers';
const pathOf = (makerId: string) => `/makers/${encodeURIComponent(makerId)}`;

export async function getMakerPreviewFn(makerId: string): Promise<IMakerPreview> {
  const { data } = await api.get<IMakerPreview>(`${pathOf(makerId)}/preview`);
  return data;
}

/** The voice actors of a title. */
export async function getActorsFn(type: string, mediaId: string): Promise<IMakerRef[]> {
  const { data } = await api.get<IMakerRef[]>(`/media/${type}/${mediaId}/actors`);
  return data;
}

export async function getFavoriteMakersFn(): Promise<IFavoriteMaker[]> {
  const { data } = await api.get<IFavoriteMaker[]>(FAVORITES);
  return data;
}

export async function addFavoriteMakerFn(makerId: string): Promise<IFavoriteMaker[]> {
  const { data } = await api.put<IFavoriteMaker[]>(`${pathOf(makerId)}/favorite`);
  return data;
}

export async function removeFavoriteMakerFn(makerId: string): Promise<IFavoriteMaker[]> {
  const { data } = await api.delete<IFavoriteMaker[]>(`${pathOf(makerId)}/favorite`);
  return data;
}

/** Saves the order and the notes. A favorite that is not in the list goes away. */
export async function arrangeMakersFn(makers: Array<{ makerId: string; note?: string }>): Promise<IFavoriteMaker[]> {
  const { data } = await api.patch<IFavoriteMaker[]>(FAVORITES, { makers });
  return data;
}

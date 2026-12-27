import api from './axiosConfig';
import type { ISeries } from '../types';

export interface TitleRef {
  type: string;
  contentId: string;
}

const path = ({ type, contentId }: TitleRef) => `${encodeURIComponent(type)}/${encodeURIComponent(contentId)}`;

export async function getSeriesFn(title: TitleRef): Promise<ISeries> {
  const { data } = await api.get<ISeries>(`/series/${path(title)}`);
  return data;
}

/** Adds a title to the series, or puts a removed one back. */
export async function addToSeriesFn(title: TitleRef, other: TitleRef): Promise<ISeries> {
  const { data } = await api.post<ISeries>(`/series/${path(title)}/titles`, { type: other.type, mediaId: other.contentId });
  return data;
}

export async function removeFromSeriesFn(title: TitleRef, other: TitleRef): Promise<ISeries> {
  const { data } = await api.delete<ISeries>(`/series/${path(title)}/titles/${path(other)}`);
  return data;
}

import type { IMediaDocument } from '../types';
import api from './axiosConfig';

export type NextTitle = Pick<
  IMediaDocument,
  'contentId' | 'type' | 'title' | 'contentImage' | 'coverImage' | 'isAdult' | 'isAdultImage' | 'originalLanguage'
>;

/** A sequel, or the next release of a series that the owner made. */
export interface SeriesNext extends NextTitle {
  mediaStatus: IMediaDocument['mediaStatus'];
  isOut: boolean;
  /** Such as `2027-04`. Null means that the source knows no date. */
  released: string | null;
}

export interface UpNext {
  /** The planned titles in the order of the owner. */
  titles: NextTitle[];
  /** The title that the owner finished before a suggestion on Home. */
  finished: NextTitle | null;
}

/** The changes of the list refresh this too. */
export const UP_NEXT_KEY = ['ImmersionList', 'upNext'];

export const getUpNextFn = async () => (await api.get<UpNext>('users/up-next')).data;

export const nextInSeriesKey = ({ type, contentId }: Pick<NextTitle, 'type' | 'contentId'>) => [...UP_NEXT_KEY, type, contentId];

export const getNextInSeriesFn = async ({ type, contentId }: Pick<NextTitle, 'type' | 'contentId'>) =>
  (await api.get<SeriesNext[]>(`series/${encodeURIComponent(type)}/${encodeURIComponent(contentId)}/next`)).data;

export async function saveUpNextFn(titles: NextTitle[]) {
  const wanted = titles.map(({ type, contentId }) => ({ type, mediaId: contentId }));
  return (await api.put<Pick<UpNext, 'titles'>>('users/up-next', { titles: wanted })).data;
}

export async function skipUpNextFn() {
  await api.post('users/up-next/skip');
}

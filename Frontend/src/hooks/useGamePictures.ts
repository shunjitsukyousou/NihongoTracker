import { useQuery } from '@tanstack/react-query';
import { getGamePicturesFn } from '../api/gamePicturesApi';
import type { IMediaDocument } from '../types';

export type PictureTitle = Pick<IMediaDocument, 'type' | 'contentId' | 'isAdult' | 'sourceCover'>;

export const gamePicturesKey = ({ type, contentId }: PictureTitle) => ['gamePictures', type, contentId];

/** The pictures of a title on this computer. */
export function useGamePictures(media: PictureTitle) {
  const { data } = useQuery({
    queryKey: gamePicturesKey(media),
    queryFn: () => getGamePicturesFn(media.type, media.contentId),
    staleTime: 0,
    // The owner comes back from the game with new pictures.
    refetchOnWindowFocus: 'always',
  });
  return data ?? [];
}

/** An own cover can hide that the work is for adults, so the source counts too. */
export const isAdultWork = (media: PictureTitle) => Boolean(media.isAdult || media.sourceCover?.isAdult);

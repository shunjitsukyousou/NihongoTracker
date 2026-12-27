import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import {
  arrangeCharactersFn,
  getFavoriteCharactersFn,
  pinCharacterFn,
  unpinCharacterFn,
} from '../api/charactersApi';
import { getApiErrorMessage } from '../utils/apiError';
import type { IFavoriteCharacter } from '../types';

const QUERY_KEY = ['favoriteCharacters'];

/** The characters that the owner pinned to the profile, with their changes. */
export function useFavoriteCharacters() {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: QUERY_KEY, queryFn: getFavoriteCharactersFn });
  const changes = {
    onSuccess: (characters: IFavoriteCharacter[]) => queryClient.setQueryData(QUERY_KEY, characters),
    onError: (error: unknown) => toast.error(getApiErrorMessage(error)),
  };
  const pin = useMutation({
    mutationFn: ({ title, characterId }: { title: { type: string; mediaId: string }; characterId: string }) =>
      pinCharacterFn(title, characterId),
    ...changes,
  });
  const unpin = useMutation({ mutationFn: unpinCharacterFn, ...changes });
  const arrange = useMutation({ mutationFn: arrangeCharactersFn, ...changes });
  return { query, pin, unpin, arrange };
}
